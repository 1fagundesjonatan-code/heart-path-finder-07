import { milestoneRatios } from "../domain/notices";

type Props = { answeredCount: number; total: number };

/** Barra dourada fixa no topo da tela, com marcos em 1/3, 2/3 e no fim. */
export function QuizProgress({ answeredCount, total }: Props) {
  const ratio = total === 0 ? 0 : answeredCount / total;
  return (
    <div
      role="progressbar"
      aria-label="Progresso do teste"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={answeredCount}
      aria-valuetext={`${answeredCount} de ${total} afirmações respondidas`}
      className="fixed inset-x-0 top-0 z-40 h-1.5 bg-border"
    >
      <div
        className="h-full bg-primary transition-[width] duration-500 ease-out motion-reduce:transition-none"
        style={{ width: `${ratio * 100}%` }}
      />
      {milestoneRatios().map((mark) => (
        <span
          key={mark}
          aria-hidden="true"
          className="absolute top-0 h-full w-0.5 bg-background"
          style={{ left: `calc(${mark * 100}% - 1px)` }}
        />
      ))}
    </div>
  );
}
