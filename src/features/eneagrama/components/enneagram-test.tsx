import { useEffect, useMemo, useReducer, useState } from "react";
import { questions } from "@/data/enneagram";
import { eraseDevice, restartDialog, saveCard } from "../content";
import { nextQuestionId } from "../domain/question-audio";
import { createQuizReducer, initialQuizState } from "../domain/quiz-state";
import { buildResultSummary } from "../domain/result-summary";
import { trackTestCompletedFn } from "../functions/save-result-fns";
import { ALLOW_VIEW_WITHOUT_SAVING, isAssessmentCardEnabled } from "../flags";
import { useQuestionAudio } from "../hooks/use-question-audio";
import { useSavedProgress } from "../hooks/use-saved-progress";
import { useStoredResult } from "../hooks/use-stored-result";
import { Landing } from "./landing/landing";
import { Quiz } from "./quiz";
import { Reminder } from "./reminder";
import { ResultBanner } from "./result-banner";
import { Results } from "./results";
import { SaveResultCard } from "./save-result-card";
import { SiteFooter, SiteHeader, SkipLink } from "./site-chrome";

const ordered = [...questions].sort((a, b) => a.order - b.order);
const cardEnabled = isAssessmentCardEnabled();
const quizReducer = createQuizReducer(ordered, { withCard: cardEnabled });

export function EnneagramTest() {
  const [state, dispatch] = useReducer(quizReducer, initialQuizState);
  const { saved, save, clear } = useSavedProgress();
  const result = useStoredResult(cardEnabled);
  const [announcement, setAnnouncement] = useState("");
  // Quem refaz o teste tinha um resultado guardado no servidor: o aviso do cartão depende disso.
  const [hadSavedResult, setHadSavedResult] = useState(false);
  const current = ordered[state.index];
  const audio = useQuestionAudio({
    active: state.phase === "quiz",
    questionId: current?.id,
    nextQuestionId: nextQuestionId(ordered, state.index),
  });

  const { phase, answers } = state;
  const isComplete = phase === "card" || phase === "results";
  const { begin } = result;

  useEffect(() => {
    if (phase !== "quiz") window.scrollTo({ top: 0, behavior: "auto" });
  }, [phase]);

  useEffect(() => {
    if (phase === "quiz") save({ answers });
    if (isComplete) clear();
  }, [phase, isComplete, answers, save, clear]);

  // Respostas completas: guarda a tentativa no aparelho (sobrevive a recarregar e a falha de rede)
  // e conta a conclusão. O evento é anônimo e não bloqueia o resultado.
  useEffect(() => {
    if (!cardEnabled || !isComplete) return;
    const { result: attempt, created } = begin(answers);
    if (!created) return;
    trackTestCompletedFn({ data: { attemptId: attempt.attemptId } }).catch((error: unknown) => {
      console.error(
        "trackTestCompleted: envio falhou",
        error instanceof Error ? error.name : "unknown",
      );
    });
  }, [isComplete, answers, begin]);

  // O clique em "Entendi" é o gesto do usuário que libera o autoplay (principalmente no iOS):
  // o áudio da afirmação atual toca aqui dentro.
  const handleBegin = () => {
    dispatch({ type: "begin" });
    if (audio.enabled && current) audio.play(current.id);
  };

  const handleResume = () => {
    if (!saved) return;
    // As respostas salvas são sempre as N primeiras da ordem: retoma na N+1 (a que a capa anuncia).
    dispatch({ type: "resume", answers: saved.answers, index: Object.keys(saved.answers).length });
  };

  const handleShowResult = () => {
    const stored = result.stored;
    if (!stored) return;
    if (stored.saved) dispatch({ type: "show_results", destination: "results" });
    else if (stored.skipped) {
      dispatch({ type: "show_results", destination: "results", answers: stored.answers });
    } else dispatch({ type: "show_results", destination: "card", answers: stored.answers });
  };

  const forgetResult = () => {
    if (result.stored?.saved) setHadSavedResult(true);
    result.clear();
  };

  const handleDiscard = () => {
    clear();
    forgetResult();
  };

  const handleRestart = () => {
    forgetResult();
    setAnnouncement("");
    dispatch({ type: "restart" });
  };

  const handleErase = () => {
    result.clear();
    setHadSavedResult(false);
    setAnnouncement(eraseDevice.announcement);
    dispatch({ type: "restart" });
  };

  const handleCardSaved = () => {
    result.markSaved();
    setHadSavedResult(false);
    setAnnouncement(saveCard.status.saved);
    dispatch({ type: "card_saved" });
  };

  const handleSkip = () => {
    result.markSkipped();
    dispatch({ type: "skip_card" });
  };

  const attempt = result.stored;
  const isResultSaved = attempt?.saved ?? false;
  // Guardado: as notas vêm do aparelho (as respostas já não ficam lá). Senão, das respostas em memória.
  const summary = useMemo(
    () => (attempt?.saved ? attempt.summary : buildResultSummary(answers)),
    [attempt, answers],
  );

  const resultsBanner = !cardEnabled ? undefined : isResultSaved ? (
    <ResultBanner saved />
  ) : ALLOW_VIEW_WITHOUT_SAVING ? (
    <ResultBanner saved={false} onSave={() => dispatch({ type: "open_card" })} />
  ) : undefined;

  return (
    <div className="grain min-h-screen">
      <SkipLink />
      <div role="status" aria-live="polite" className="sr-only">
        {announcement}
      </div>
      {phase === "intro" ? (
        <Landing
          total={ordered.length}
          saved={saved}
          storedResult={result.stored}
          onStart={() => dispatch({ type: "start" })}
          onResume={handleResume}
          onShowResult={handleShowResult}
          onDiscard={handleDiscard}
        />
      ) : (
        <>
          <SiteHeader />
          <main id="conteudo" tabIndex={-1}>
            {phase === "reminder" && <Reminder onContinue={handleBegin} />}
            {phase === "quiz" && current && (
              <Quiz
                question={current}
                index={state.index}
                total={ordered.length}
                answeredCount={Object.keys(answers).length}
                selected={answers[current.id]}
                onChoose={(value) => dispatch({ type: "answer", value })}
                onBack={() => dispatch({ type: "back" })}
                onForward={() => dispatch({ type: "forward" })}
                voice={{
                  enabled: audio.enabled,
                  status: audio.status,
                  onToggle: audio.toggle,
                  onReplay: audio.replay,
                }}
              />
            )}
            {phase === "card" && attempt && !attempt.saved && (
              <SaveResultCard
                attemptId={attempt.attemptId}
                answers={attempt.answers}
                allowSkip={ALLOW_VIEW_WITHOUT_SAVING}
                previousSaved={hadSavedResult}
                onSaved={handleCardSaved}
                onSkip={handleSkip}
                onRotateAttempt={result.rotateAttempt}
              />
            )}
            {phase === "results" && (
              <Results
                summary={summary}
                onErase={cardEnabled && attempt ? handleErase : undefined}
                isSaved={isResultSaved}
                onRestart={handleRestart}
                restartNote={
                  !cardEnabled
                    ? restartDialog.legacy
                    : isResultSaved
                      ? restartDialog.saved
                      : restartDialog.unsaved
                }
                focusTitle={cardEnabled}
                banner={resultsBanner}
              />
            )}
          </main>
          <SiteFooter />
        </>
      )}
    </div>
  );
}
