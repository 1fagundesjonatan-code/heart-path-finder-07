import { useEffect, useReducer } from "react";
import { questions } from "@/data/enneagram";
import { nextQuestionId } from "../domain/question-audio";
import { createQuizReducer, initialQuizState } from "../domain/quiz-state";
import { useQuestionAudio } from "../hooks/use-question-audio";
import { useSavedProgress } from "../hooks/use-saved-progress";
import { Landing } from "./landing/landing";
import { Quiz } from "./quiz";
import { Reminder } from "./reminder";
import { Results } from "./results";
import { SiteFooter, SiteHeader, SkipLink } from "./site-chrome";

const ordered = [...questions].sort((a, b) => a.order - b.order);
const quizReducer = createQuizReducer(ordered);

export function EnneagramTest() {
  const [state, dispatch] = useReducer(quizReducer, initialQuizState);
  const { saved, save, clear } = useSavedProgress();
  const current = ordered[state.index];
  const audio = useQuestionAudio({
    active: state.phase === "quiz",
    questionId: current?.id,
    nextQuestionId: nextQuestionId(ordered, state.index),
  });

  useEffect(() => {
    if (state.phase !== "quiz") window.scrollTo({ top: 0, behavior: "auto" });
  }, [state.phase]);

  useEffect(() => {
    if (state.phase === "quiz") save({ answers: state.answers });
    if (state.phase === "results") clear();
  }, [state.phase, state.answers, save, clear]);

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

  return (
    <div className="grain min-h-screen">
      <SkipLink />
      {state.phase === "intro" ? (
        <Landing
          total={ordered.length}
          saved={saved}
          onStart={() => dispatch({ type: "start" })}
          onResume={handleResume}
          onDiscard={clear}
        />
      ) : (
        <>
          <SiteHeader />
          <main id="conteudo" tabIndex={-1}>
            {state.phase === "reminder" && <Reminder onContinue={handleBegin} />}
            {state.phase === "quiz" && current && (
              <Quiz
                question={current}
                index={state.index}
                total={ordered.length}
                answeredCount={Object.keys(state.answers).length}
                selected={state.answers[current.id]}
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
            {state.phase === "results" && (
              <Results answers={state.answers} onRestart={() => dispatch({ type: "restart" })} />
            )}
          </main>
          <SiteFooter />
        </>
      )}
    </div>
  );
}
