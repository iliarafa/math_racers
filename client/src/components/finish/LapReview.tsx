import { useId, useLayoutEffect, useRef } from "react";
import { ArrowLeft, ChevronDown, Play, Share2, X } from "lucide-react";
import { Link } from "wouter";
import { formatRaceTime, lapColorCounts, SECTOR_HEX, type SectorColor } from "@/lib/raceReport";
import "./RaceReport.css";

type ReviewLap = {
  question: string;
  correctAnswer: number;
  wrongAttempts?: number[];
  responseTime: number;
  sectorColor: SectorColor;
};

type ReviewProps = {
  laps: readonly ReviewLap[];
  circuitName: string;
  flagSrc: string;
  onClose: () => void;
} & (
  | { kind: "session"; stints: readonly { startIndex: number; endIndex: number; time: number }[] }
  | { kind: "debrief"; onShare: () => void; revealed: ReadonlySet<number>; onReveal: (index: number) => void }
);

/** The practice log shows solutions immediately. In a race the driver can reveal each missed answer. */
export function LapReview(props: ReviewProps) {
  const { laps, onClose } = props;
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const practice = props.kind === "session";
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);

  return (
    <dialog ref={dialog} className="lap-review" aria-labelledby={title} onCancel={onClose}>
      <div className="report-layout">
        <header className="flex items-center justify-between gap-2">
          <div>
            <div className="report-track"><img src={props.flagSrc} alt="" />{props.circuitName}</div>
            <h2 id={title}>{practice ? "Session Log" : "Debrief"}</h2>
          </div>
          {!practice && (
            <button type="button" aria-label="Close debrief" className="grid size-11 place-items-center"
              data-testid="button-close-debrief" onClick={onClose}><X size={22} /></button>
          )}
        </header>
        <div className="relative min-h-0 overflow-y-auto overscroll-contain">
          {practice ? (
            <>
              <p className="mb-3 text-sm text-[#c5cede]">
                {laps.length === 0 ? "No answers yet" : laps.length + (laps.length === 1 ? " question answered" : " questions answered")}
              </p>
              {props.stints.map(({ startIndex, endIndex, time }, i) => {
                const correct = laps.slice(startIndex, endIndex).filter(l => !l.wrongAttempts?.length).length;
                const duration = time - (props.stints[i - 1]?.time ?? 0);
                return (
                  <div key={i} className="mb-2 flex flex-wrap justify-between gap-2 rounded-xl bg-school-panel p-3 text-sm">
                    <strong>Stint {i + 1}</strong>
                    {endIndex > startIndex && <span className="text-[#56edb3]">{correct}/{endIndex - startIndex} correct</span>}
                    <span>{formatRaceTime(duration)}</span>
                  </div>
                );
              })}
            </>
          ) : (
            <div className="report-counts mb-2">
              {lapColorCounts(laps).map(({ color, count }) => (
                <span key={color} style={{ color: SECTOR_HEX[color] }}>{count} {color}</span>
              ))}
            </div>
          )}
          <ol>
            {laps.map((lap, index) => {
              const attempts = lap.wrongAttempts ?? [];
              const missed = attempts.length > 0;
              const showAnswer = practice || !missed || props.revealed.has(index);
              const line = <>
                <span className="text-sm font-bold" style={{ color: SECTOR_HEX[lap.sectorColor] }}>
                  <span className="sr-only">{lap.sectorColor} lap </span>{index + 1}
                </span>
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  <span className="font-bold">{lap.question}</span>
                  {showAnswer && <strong className="text-[#56edb3]">{lap.question.includes("=") ? " · x = " : " = "}{lap.correctAnswer}</strong>}
                  {missed && (
                    <span className="block text-sm text-[#ff8888]">Tried {attempts.join(" · ")}</span>
                  )}
                </span>
                <span className="flex items-center gap-1 text-sm text-[#c5cede]">
                  {(lap.responseTime / 1000).toFixed(practice ? 1 : 3)}s
                  {missed && !practice && <ChevronDown size={16} className={showAnswer ? "rotate-180" : ""} />}
                </span>
              </>;
              return (
                <li key={index}>
                  {missed && !practice ? (
                    <button type="button" className="lap-line web-hover-glass" onClick={() => props.onReveal(index)}
                      aria-expanded={showAnswer}>
                      {line}<span className="sr-only">{showAnswer ? "Hide answer" : "Show answer"}</span>
                    </button>
                  ) : <div className="lap-line">{line}</div>}
                </li>
              );
            })}
          </ol>
        </div>
        <div className="report-actions">
          <button type="button" className="report-action bg-race-action text-school-ink web-hover-darken"
            onClick={onClose} data-testid={practice ? "button-back-to-track" : "button-close-debrief-bottom"}>
            {practice ? <><Play size={18} /> Back to Track</> : <><ArrowLeft size={20} /> Back to result</>}
          </button>
          <div className="report-links">
            {practice ? <Link href="/hub" replace className="report-action">End Session</Link> : (
              <button type="button" className="report-action" data-testid="button-share-debrief" onClick={props.onShare}>
                <Share2 size={16} /> Share
              </button>
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
}
