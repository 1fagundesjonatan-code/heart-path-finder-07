import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { GraphApiError, type GraphClient, type PhoneNumberInfo } from "./graph-client.server";
import { decryptToken, encryptToken } from "./token-crypto.server";

type Client = SupabaseClient<Database>;

export type ConnectionStatus = {
  status: "disconnected" | "connected" | "error";
  displayPhoneNumber: string | null;
  verifiedName: string | null;
  qualityRating: string | null;
  connectedAt: string;
  agentEnabled: boolean;
  allowlist: string[];
};

/** Mensagens de pt-BR que a UI mostra direto (a camada de fns repassa `error.message`). */
export class ConnectionError extends Error {}

const STATUS_COLUMNS =
  "status, display_phone_number, verified_name, quality_rating, onboarded_at, agent_enabled, agent_allowlist";
const FULL_COLUMNS = `id, waba_id, phone_number_id, access_token_ciphertext, ${STATUS_COLUMNS}`;
const UNIQUE_VIOLATION = "23505";
/** Sobrescreve o token ao desconectar (a coluna é not null). Não decifra, então nunca vira credencial. */
const REVOKED_TOKEN = "revoked";

type StatusRow = {
  status: string;
  display_phone_number: string | null;
  verified_name: string | null;
  quality_rating: string | null;
  onboarded_at: string;
  agent_enabled: boolean;
  agent_allowlist: string[];
};

type LiveConnection = StatusRow & {
  id: number;
  waba_id: string;
  phone_number_id: string;
  access_token_ciphertext: string;
};

export function toConnectionStatus(row: StatusRow): ConnectionStatus {
  return {
    status:
      row.status === "connected"
        ? "connected"
        : row.status === "disconnected"
          ? "disconnected"
          : "error",
    displayPhoneNumber: row.display_phone_number,
    verifiedName: row.verified_name,
    qualityRating: row.quality_rating,
    connectedAt: row.onboarded_at,
    agentEnabled: row.agent_enabled,
    allowlist: row.agent_allowlist,
  };
}

/** Conexão viva, ou a mais recente desconectada (para a UI mostrar o último número); null se nunca houve. */
export async function readConnectionStatus(client: Client): Promise<ConnectionStatus | null> {
  const live = await client
    .from("whatsapp_connections")
    .select(STATUS_COLUMNS)
    .neq("status", "disconnected")
    .maybeSingle();
  if (live.error)
    throw new Error("Não foi possível carregar a conexão do WhatsApp.", { cause: live.error });
  if (live.data) return toConnectionStatus(live.data);

  const last = await client
    .from("whatsapp_connections")
    .select(STATUS_COLUMNS)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (last.error)
    throw new Error("Não foi possível carregar a conexão do WhatsApp.", { cause: last.error });
  return last.data ? toConnectionStatus(last.data) : null;
}

/** Só o servidor com service role lê o token cifrado. */
async function readLiveConnection(admin: Client): Promise<LiveConnection | null> {
  const { data, error } = await admin
    .from("whatsapp_connections")
    .select(FULL_COLUMNS)
    .neq("status", "disconnected")
    .maybeSingle();
  if (error) throw new Error("Não foi possível carregar a conexão do WhatsApp.", { cause: error });
  return data;
}

function logGraphError(scope: string, error: unknown) {
  if (error instanceof GraphApiError) {
    console.error(`whatsapp connection: ${scope}`, {
      status: error.status,
      code: error.code,
      fbtraceId: error.fbtraceId,
    });
  } else {
    console.error(`whatsapp connection: ${scope}`, {
      name: error instanceof Error ? error.name : "unknown",
    });
  }
}

export function choosePhoneNumber(
  phones: readonly PhoneNumberInfo[],
  requestedId: string | undefined,
): PhoneNumberInfo | null {
  const requested = requestedId ? phones.find((p) => p.id === requestedId) : undefined;
  if (requested) return requested;
  const coexisting = phones.find((p) => p.isOnBizApp && p.platformType === "CLOUD_API");
  return coexisting ?? (phones.length === 1 ? (phones[0] ?? null) : null);
}

export type SignupInput = { code: string; wabaId?: string; phoneNumberId?: string };
export type ConnectionDeps = {
  admin: Client;
  graph: Pick<
    GraphClient,
    | "exchangeCode"
    | "discoverWabaId"
    | "listPhoneNumbers"
    | "subscribeApp"
    | "unsubscribeApp"
    | "getPhoneNumber"
    | "inspectToken"
  >;
  encryptionKey: string;
};

/**
 * Conclui o Cadastro Incorporado em coexistência: troca o code, valida o WABA com o token, grava a
 * conexão (agente desligado) e assina os webhooks. Não chama `register` (o número já está registrado).
 */
export async function completeSignup(
  { admin, graph, encryptionKey }: ConnectionDeps,
  input: SignupInput,
  userId: string,
): Promise<ConnectionStatus> {
  let token: string;
  let wabaId: string | null | undefined = input.wabaId;
  let phones: PhoneNumberInfo[];
  try {
    token = (await graph.exchangeCode(input.code)).accessToken;
    wabaId ??= await graph.discoverWabaId(token);
    if (!wabaId) throw new ConnectionError("A Meta não informou a conta do WhatsApp Business.");
    phones = await graph.listPhoneNumbers(wabaId, token);
  } catch (error) {
    if (error instanceof ConnectionError) throw error;
    logGraphError("troca do código ou consulta do WABA", error);
    throw new ConnectionError(
      "Não foi possível validar a conexão com a Meta. O código vale 5 minutos: clique em Conectar e refaça.",
      { cause: error },
    );
  }

  const phone = choosePhoneNumber(phones, input.phoneNumberId);
  if (!phone) {
    throw new ConnectionError(
      "Nenhum número do WhatsApp Business App foi encontrado nesta conta. Refaça o cadastro e escaneie o QR no app.",
    );
  }

  return persistConnection({ admin, graph, encryptionKey }, { wabaId, phone, token }, userId);
}

type PersistInput = { wabaId: string; phone: PhoneNumberInfo; token: string };

/** Grava a conexão (upsert por phone_number_id) e assina os webhooks; falha na assinatura marca needs_reconnect. */
async function persistConnection(
  { admin, graph, encryptionKey }: ConnectionDeps,
  { wabaId, phone, token }: PersistInput,
  userId: string,
): Promise<ConnectionStatus> {
  const fields = {
    status: "connected",
    waba_id: wabaId,
    display_phone_number: phone.displayPhoneNumber,
    verified_name: phone.verifiedName,
    quality_rating: phone.qualityRating,
    access_token_ciphertext: encryptToken(token, encryptionKey),
    onboarded_at: new Date().toISOString(),
    sync_error: null,
    connected_by: userId,
  };

  // Reconectar o mesmo número atualiza a linha: agent_enabled e allowlist não são tocados.
  const existing = await admin
    .from("whatsapp_connections")
    .select("id")
    .eq("phone_number_id", phone.id)
    .maybeSingle();
  if (existing.error) {
    throw new Error("Não foi possível gravar a conexão.", { cause: existing.error });
  }
  const write = existing.data
    ? await admin.from("whatsapp_connections").update(fields).eq("id", existing.data.id)
    : await admin.from("whatsapp_connections").insert({ ...fields, phone_number_id: phone.id });
  if (write.error?.code === UNIQUE_VIOLATION) {
    throw new ConnectionError(
      "Já existe outro número conectado. Desconecte-o antes de conectar este.",
    );
  }
  if (write.error) throw new Error("Não foi possível gravar a conexão.", { cause: write.error });

  try {
    await graph.subscribeApp(wabaId, token);
  } catch (error) {
    logGraphError("assinatura dos webhooks", error);
    await admin
      .from("whatsapp_connections")
      .update({ status: "needs_reconnect", sync_error: "Falha ao assinar os webhooks" })
      .eq("phone_number_id", phone.id);
    throw new ConnectionError(
      "O número foi vinculado, mas não foi possível assinar os eventos de mensagem. Refaça a conexão.",
      { cause: error },
    );
  }

  const status = await readConnectionStatus(admin);
  if (!status) throw new Error("Conexão gravada, mas não encontrada.");
  return status;
}

export type ManualConnectionInput = { wabaId: string; phoneNumberId: string; accessToken: string };
export type ManualConnectionResult = { connection: ConnectionStatus; warning: string | null };

const REQUIRED_SCOPES = ["whatsapp_business_messaging", "whatsapp_business_management"] as const;
const INVALID_TOKEN_MESSAGE =
  "A Meta recusou o token. Gere um novo token permanente com as permissões whatsapp_business_messaging e whatsapp_business_management e confira se o usuário do sistema tem acesso à conta.";

function manualGraphError(scope: string, error: unknown, notFoundMessage: string): ConnectionError {
  logGraphError(scope, error);
  if (error instanceof GraphApiError) {
    if (error.isAuthFailure) return new ConnectionError(INVALID_TOKEN_MESSAGE, { cause: error });
    if (!error.isTransient) return new ConnectionError(notFoundMessage, { cause: error });
  }
  return new ConnectionError("Não foi possível consultar a Meta agora. Tente de novo.", {
    cause: error,
  });
}

/** Avalia escopos e validade pelo debug_token; devolve um aviso (não bloqueia) quando o token expira. */
async function inspectManualToken(
  graph: ConnectionDeps["graph"],
  token: string,
): Promise<string | null> {
  let info: Awaited<ReturnType<ConnectionDeps["graph"]["inspectToken"]>>;
  try {
    info = await graph.inspectToken(token);
  } catch (error) {
    // O token já foi aceito pela Graph; sem a inspeção só perdemos o aviso de escopo e validade.
    logGraphError("inspeção do token", error);
    return null;
  }
  if (!info.isValid) throw new ConnectionError(INVALID_TOKEN_MESSAGE);
  const missing = REQUIRED_SCOPES.filter((scope) => !info.scopes.includes(scope));
  if (missing.length > 0) {
    throw new ConnectionError(
      `O token não tem a permissão ${missing.join(" e ")}. Gere o token de novo marcando as duas permissões do WhatsApp.`,
    );
  }
  return info.expiresAt === null
    ? null
    : "Este token expira. Quando vencer o agente para de responder: gere um token com validade Nunca.";
}

/**
 * Conecta um número já cadastrado na Meta com token permanente de usuário do sistema (sem Cadastro
 * Incorporado). Valida token, número e vínculo com o WABA antes de gravar. Não chama `register`.
 */
export async function completeManualConnection(
  deps: ConnectionDeps,
  { wabaId, phoneNumberId, accessToken }: ManualConnectionInput,
  userId: string,
): Promise<ManualConnectionResult> {
  const { graph } = deps;
  const phone = await graph.getPhoneNumber(phoneNumberId, accessToken).catch((error: unknown) => {
    throw manualGraphError(
      "consulta do número (manual)",
      error,
      "Número não encontrado. Confira o ID do número de telefone.",
    );
  });

  const phones = await graph.listPhoneNumbers(wabaId, accessToken).catch((error: unknown) => {
    throw manualGraphError(
      "lista de números do WABA (manual)",
      error,
      "Conta do WhatsApp Business não encontrada. Confira o ID da conta.",
    );
  });
  if (!phones.some((p) => p.id === phone.id)) {
    throw new ConnectionError("Este número não pertence à conta do WhatsApp Business informada.");
  }

  const warning = await inspectManualToken(graph, accessToken);
  const connection = await persistConnection(deps, { wabaId, phone, token: accessToken }, userId);
  return { connection, warning };
}

/** Consulta nome verificado e qualidade na Meta. Token inválido marca a conexão como "precisa reconectar". */
export async function refreshConnection({
  admin,
  graph,
  encryptionKey,
}: ConnectionDeps): Promise<ConnectionStatus> {
  const connection = await readLiveConnection(admin);
  if (!connection) throw new ConnectionError("Nenhum número conectado.");

  try {
    const info = await graph.getPhoneNumber(
      connection.phone_number_id,
      decryptToken(connection.access_token_ciphertext, encryptionKey),
    );
    const { error } = await admin
      .from("whatsapp_connections")
      .update({
        display_phone_number: info.displayPhoneNumber,
        verified_name: info.verifiedName,
        quality_rating: info.qualityRating,
        status: "connected",
        sync_error: null,
      })
      .eq("id", connection.id);
    if (error) throw new Error("Não foi possível atualizar a conexão.", { cause: error });
  } catch (error) {
    if (error instanceof GraphApiError && error.isAuthFailure) {
      await admin
        .from("whatsapp_connections")
        .update({ status: "needs_reconnect", sync_error: "Token da Meta inválido ou expirado" })
        .eq("id", connection.id);
      logGraphError("token inválido", error);
      throw new ConnectionError("A Meta recusou o acesso. Reconecte o WhatsApp.", { cause: error });
    }
    if (error instanceof GraphApiError) {
      logGraphError("consulta do número", error);
      throw new ConnectionError("Não foi possível consultar a Meta agora. Tente de novo.", {
        cause: error,
      });
    }
    throw error;
  }

  const status = await readConnectionStatus(admin);
  if (!status) throw new Error("Conexão não encontrada.");
  return status;
}

/**
 * Desliga o agente e encerra a conexão deste lado. A desvinculação completa em coexistência só é
 * feita no app (Configurações > Conta > Plataforma de negócios > Desconectar conta).
 */
export async function disconnectConnection({
  admin,
  graph,
  encryptionKey,
}: ConnectionDeps): Promise<ConnectionStatus> {
  const connection = await readLiveConnection(admin);
  if (!connection) throw new ConnectionError("Nenhum número conectado.");

  try {
    await graph.unsubscribeApp(
      connection.waba_id,
      decryptToken(connection.access_token_ciphertext, encryptionKey),
    );
  } catch (error) {
    // Token já revogado ou assinatura inexistente não impedem de desconectar localmente.
    logGraphError("cancelamento da assinatura", error);
  }

  const { error } = await admin
    .from("whatsapp_connections")
    .update({ status: "disconnected", access_token_ciphertext: REVOKED_TOKEN })
    .eq("id", connection.id);
  if (error) throw new Error("Não foi possível desconectar.", { cause: error });

  const status = await readConnectionStatus(admin);
  if (!status) throw new Error("Conexão não encontrada.");
  return status;
}
