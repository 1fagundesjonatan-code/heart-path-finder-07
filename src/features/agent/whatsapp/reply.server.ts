import { dailyWindowStart } from "../domain/chat-input";
import { CRISIS_RESPONSE, detectCrisisSignals } from "../domain/crisis";
import { normalizeTurns } from "../domain/normalize-turns";
import {
  getLeadStageSkipReason,
  getSkipReason,
  pauseUntilAfterAiHandoff,
  type SkipReason,
} from "../domain/whatsapp/gate";
import {
  AI_NOTICE,
  HANDOFF_NOTICE,
  OPT_IN_CONFIRMATION,
  OPT_OUT_CONFIRMATION,
  UNSUPPORTED_MEDIA_NOTICE,
} from "../domain/whatsapp/notices";
import { isOptIn, isOptOut } from "../domain/whatsapp/opt-out";
import { formatForWhatsApp, splitForWhatsApp } from "../domain/whatsapp/split-message";
import { GraphApiError, type GraphClient } from "./graph-client.server";
import type { LeadRecord, ReplyContext, StoredMessage, WhatsappStore } from "./store";

const HISTORY_LIMIT = 20;
const DAY_MS = 24 * 60 * 60 * 1000;

export type ChatTurn = { role: "user" | "assistant"; content: string };

/** Resultado da geração: texto cru (markdown), recusa do modelo ou ausência de versão ativa. */
export type GenerateResult =
  | { kind: "text"; text: string }
  | { kind: "refused" }
  /** O limite de saída acabou no raciocínio, sem texto: sem retry, o cliente recebe aviso. */
  | { kind: "no_response" }
  | { kind: "no_active_version" };

export type ReplyDeps = {
  store: WhatsappStore;
  graph: Pick<GraphClient, "sendText" | "markReadWithTyping">;
  decryptToken: (ciphertext: string) => string;
  generate: (input: {
    conversationId: string;
    turns: ChatTurn[];
    lead: LeadRecord;
  }) => Promise<GenerateResult>;
  recordCrisis: (conversationId: string) => Promise<void>;
  dailyLimit: number;
  now?: () => Date;
};

export type ReplyOutcome =
  | { kind: "replied" }
  | {
      kind: "skipped";
      reason:
        | SkipReason
        | "interrupted"
        | "no_active_version"
        | "unsupported_media"
        | "handed_to_human"
        | "handed_to_human_notice_failed";
    }
  | { kind: "ignored"; reason: "not_found" | "already_handled" };

type Run = { deps: ReplyDeps; ctx: ReplyContext; now: Date; token: string };

function errorCodeOf(error: unknown): string {
  return error instanceof GraphApiError && error.code !== null ? String(error.code) : "send_failed";
}

async function runSideEffect(label: string, effect: () => Promise<void>): Promise<void> {
  try {
    await effect();
  } catch (error) {
    console.error(`whatsapp reply: ${label} falhou`, {
      name: error instanceof Error ? error.name : "unknown",
    });
  }
}

function toTurns(messages: StoredMessage[]): ChatTurn[] {
  return messages.flatMap((message): ChatTurn[] => {
    if (!message.body || message.status === "failed" || message.status === "pending") return [];
    return [{ role: message.direction === "in" ? "user" : "assistant", content: message.body }];
  });
}

/**
 * Grava as saídas como 'pending' ANTES de enviar e promove cada uma a 'sent' com o wamid.
 * Falha na primeira parte e transitória: relança para o Inngest tentar de novo (nada foi enviado).
 * Depois que algo saiu, nunca relança, para não duplicar mensagem.
 */
async function sendTexts({ deps, ctx, now, token }: Run, bodies: string[]): Promise<number> {
  const { store, graph } = deps;
  const rows = await store.insertPendingOutbound(ctx.conversation.id, bodies);
  const { contact, connection } = ctx;
  let sent = 0;

  for (const [index, row] of rows.entries()) {
    try {
      const { wamid } = await graph.sendText({
        phoneNumberId: connection.phoneNumberId,
        token,
        ...(contact.phone ? { to: contact.phone } : { recipient: contact.bsuid }),
        body: bodies[index] ?? "",
      });
      await store.completeOutbound(row.id, { wamid });
      sent += 1;
    } catch (error) {
      const code = errorCodeOf(error);
      console.error("whatsapp reply: envio falhou", { code, part: index });
      for (const rest of rows.slice(index))
        await store.completeOutbound(rest.id, { errorCode: code });
      const retryable = error instanceof GraphApiError && error.isTransient;
      if (sent === 0 && retryable) throw error;
      break;
    }
  }
  if (sent > 0) {
    await store.touchConversation({ contactId: contact.id, at: now.toISOString(), inbound: false });
  }
  return sent;
}

/** O indicador "Mentor respondendo" é cosmético: falhar aqui nunca impede (nem esconde) a resposta. */
async function setReplyingIndicator({ deps, ctx }: Run, replying: boolean): Promise<void> {
  try {
    await deps.store.setLeadAgentReplying(ctx.lead.id, replying);
  } catch (error) {
    console.error("whatsapp reply: indicador do agente falhou", {
      replying,
      name: error instanceof Error ? error.name : "unknown",
    });
  }
}

async function replyAndFinish(run: Run, bodies: string[]): Promise<ReplyOutcome> {
  await sendTexts(run, bodies);
  await run.deps.store.markInbound(run.ctx.message.id, "read");
  return { kind: "replied" };
}

async function skip(
  run: Run,
  reason: Extract<ReplyOutcome, { kind: "skipped" }>["reason"],
): Promise<ReplyOutcome> {
  await run.deps.store.markInbound(run.ctx.message.id, "skipped", reason);
  return { kind: "skipped", reason };
}

/**
 * O Mentor IA não conseguiu responder: avisa o cliente e passa a conversa para a equipe.
 * Pausa e atenção vêm antes do envio e nunca o bloqueiam. Se o envio falhar de forma transitória
 * (nada saiu), a pausa é desfeita para o retry não cair no gate "paused" e perder o aviso.
 */
async function handOffToHuman(run: Run): Promise<ReplyOutcome> {
  const { store } = run.deps;
  const { conversation, lead } = run.ctx;
  await runSideEffect("pausa da passagem para humano", () =>
    store.pauseAgent(conversation.id, pauseUntilAfterAiHandoff(run.now)),
  );
  await runSideEffect("atenção da passagem para humano", () =>
    store.setLeadAttention(lead.id, "ai_handoff"),
  );
  let sent: number;
  try {
    sent = await sendTexts(run, [HANDOFF_NOTICE]);
  } catch (error) {
    try {
      await store.pauseAgent(conversation.id, run.now);
    } catch (undoError) {
      // O retry vai cair em "paused" e o aviso se perde: precisa de alarme.
      console.error(
        "whatsapp reply: desfazer a pausa da passagem para humano falhou, aviso pode se perder",
        {
          name: undoError instanceof Error ? undoError.name : "unknown",
        },
      );
    }
    throw error;
  }
  await store.markInbound(run.ctx.message.id, "read");
  if (sent === 0) {
    console.error("whatsapp reply: aviso de passagem para humano não foi entregue", {
      conversationId: conversation.id,
    });
    return { kind: "skipped", reason: "handed_to_human_notice_failed" };
  }
  return { kind: "skipped", reason: "handed_to_human" };
}

/**
 * Processa uma mensagem recebida. Idempotente: só age sobre status 'received' e, se achar saída
 * 'pending' órfã (tentativa anterior morreu no meio do envio), NÃO reenvia (R-W10).
 * O Inngest garante uma execução por conversa por vez (concurrency 1), então 'pending' órfã é segura de varrer.
 */
export async function processInboundMessage(
  messageId: number,
  deps: ReplyDeps,
): Promise<ReplyOutcome> {
  const { store } = deps;
  const now = (deps.now ?? (() => new Date()))();

  const ctx = await store.getReplyContext(messageId);
  if (!ctx || ctx.message.direction !== "in") return { kind: "ignored", reason: "not_found" };

  const orphans = await store.failPendingAgentMessages(ctx.conversation.id, "interrupted");
  if (ctx.message.status !== "received") return { kind: "ignored", reason: "already_handled" };

  const run: Run = { deps, ctx, now, token: "" };
  if (orphans > 0) return skip(run, "interrupted");

  const text = ctx.message.body ?? "";
  const isCrisis = detectCrisisSignals(text);
  // Crise e opt-out/opt-in passam por cima da pausa (handoff, eco, manual) e da etapa do lead.
  // Não despausam o agente: as mensagens comuns seguintes continuam em "paused".
  const bypassesPause = isCrisis || isOptOut(text) || (ctx.contact.optedOut && isOptIn(text));
  const repliesToday = await store.countAgentMessagesSince(
    ctx.conversation.id,
    dailyWindowStart(now),
  );

  const reason = getSkipReason({
    connectionStatus: ctx.connection.status,
    agentEnabled: ctx.connection.agentEnabled,
    allowlist: ctx.connection.allowlist,
    contactPhone: ctx.contact.phone,
    pausedUntil:
      ctx.conversation.pausedUntil && !bypassesPause
        ? new Date(ctx.conversation.pausedUntil)
        : null,
    // "voltar" precisa passar pelo gate mesmo com o contato em opt-out
    optedOut: ctx.contact.optedOut && !isOptIn(text),
    lastInboundAt: ctx.conversation.lastInboundAt,
    repliesToday,
    // crise sempre responde, mesmo com o limite diário estourado
    dailyLimit: isCrisis ? Number.POSITIVE_INFINITY : deps.dailyLimit,
    now,
  });
  if (reason) return skip(run, reason);

  // O resto respeita o silêncio do agente na etapa do lead.
  const leadReason = bypassesPause ? null : getLeadStageSkipReason(ctx.lead.stage);
  if (leadReason) return skip(run, leadReason);

  run.token = deps.decryptToken(ctx.connection.tokenCiphertext);
  const { contact } = ctx;

  if (ctx.message.kind !== "text" || !text.trim()) {
    const alreadyTold = await store.hasAgentBodySince(
      ctx.conversation.id,
      UNSUPPORTED_MEDIA_NOTICE,
      new Date(now.getTime() - DAY_MS),
    );
    if (alreadyTold) return skip(run, "unsupported_media");
    await sendTexts(run, [UNSUPPORTED_MEDIA_NOTICE]);
    await store.markInbound(ctx.message.id, "skipped", "unsupported_media");
    return { kind: "skipped", reason: "unsupported_media" };
  }

  if (isOptOut(text)) {
    await store.setContactFlags(contact.id, { optedOutAt: now.toISOString() });
    return replyAndFinish(run, [OPT_OUT_CONFIRMATION]);
  }
  if (contact.optedOut && isOptIn(text)) {
    await store.setContactFlags(contact.id, { optedOutAt: null });
    return replyAndFinish(run, [OPT_IN_CONFIRMATION]);
  }

  if (!contact.noticeSentAt) {
    await sendTexts(run, [AI_NOTICE]);
    await store.setContactFlags(contact.id, { noticeSentAt: now.toISOString() });
  }

  // Só chega aqui quem vai receber resposta; falha do indicador não impede a resposta.
  try {
    await deps.graph.markReadWithTyping({
      phoneNumberId: ctx.connection.phoneNumberId,
      token: run.token,
      wamid: ctx.message.wamid ?? "",
    });
  } catch (error) {
    console.error("whatsapp reply: indicador de digitação falhou", { code: errorCodeOf(error) });
  }

  if (isCrisis) {
    // Registro e alerta vêm antes do envio (sobrevivem a retries esgotados) e nunca bloqueiam a resposta de crise.
    await runSideEffect("registro de crise", () => deps.recordCrisis(ctx.conversation.id));
    if (ctx.lead.stage === "handed_off" || ctx.lead.stage === "in_care") {
      await runSideEffect("alerta de crise no lead", () =>
        store.setLeadAttention(ctx.lead.id, "crisis"),
      );
    }
    return replyAndFinish(run, splitForWhatsApp(CRISIS_RESPONSE));
  }

  await setReplyingIndicator(run, true);
  try {
    const history = await store.listRecentMessages(ctx.conversation.id, HISTORY_LIMIT);
    // O Claude exige começar e terminar em mensagem do cliente. O aviso de IA acabou de ser
    // gravado depois da mensagem (id maior), então ela é a última; a janela pode começar no agente.
    const turns = normalizeTurns(toTurns(history.filter((m) => m.id <= ctx.message.id)));
    if (turns.length === 0) throw new Error("Histórico sem mensagem do cliente ao final");
    const generated = await deps.generate({
      conversationId: ctx.conversation.id,
      turns,
      lead: ctx.lead,
    });
    if (generated.kind === "no_active_version") return await skip(run, "no_active_version");
    // Recusa e limite de saída esgotado: sem retry (repetir a entrada seria gasto sem ganho).
    if (generated.kind === "refused" || generated.kind === "no_response") {
      return await handOffToHuman(run);
    }

    const parts = splitForWhatsApp(formatForWhatsApp(generated.text));
    if (parts.length === 0) throw new Error("O modelo devolveu resposta vazia");
    return await replyAndFinish(run, parts);
  } finally {
    await setReplyingIndicator(run, false);
  }
}
