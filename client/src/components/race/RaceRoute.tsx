import { memo, useMemo } from "react";
import { raceRoute } from "@/lib/raceRoute";

interface Props {
  circuitId: string;
  laps: number;
  completed: number;
  rival?: number;
}

// A second view of the existing lap counts. Never own a clock, answer or race here.
export const RaceRoute = memo(function RaceRoute({ circuitId, completed, rival, laps }: Props) {
  const route = useMemo(() => raceRoute(circuitId), [circuitId]);
  if (!route || laps < 1) return null;
  const { path, length, unit, viewBox, at } = route;
  const car = at(completed / laps);
  const other = rival === undefined ? null : at(rival / laps);
  const start = at(0);
  const nearStart = at(0.002);
  const angle = Math.atan2(nearStart.y - start.y, nearStart.x - start.x) * 180 / Math.PI;
  const close = other && Math.hypot(car.x - other.x, car.y - other.y) < unit * 15;

  return (
    <svg className="race-route" viewBox={viewBox} aria-hidden="true" data-testid="race-route">
      <g strokeLinejoin="round" fill="none">
        <path d={path} stroke="#47546c" strokeWidth={unit * 12} />
        <path d={path} stroke="#172130" strokeWidth={unit * 8} />
        <path d={path} stroke="var(--color-race-red)" strokeWidth={unit * 4.5}
          strokeLinecap="round" strokeDasharray={`${length * completed / laps} ${length}`} />
      </g>
      <g transform={`translate(${start.x} ${start.y}) rotate(${angle}) scale(${unit})`}>
        <rect x="-4" y="-10" width="8" height="20" fill="white" />
        <path fill="#10141c" d="M-4 -10h4v4h-4zM0 -6h4v4H0zM-4 -2h4v4h-4zM0 2h4v4H0zM-4 6h4v4h-4z" />
      </g>
      {other && <circle cx={other.x} cy={other.y} r={(close ? 12 : 8) * unit} fill="#c3cede" stroke="#0b101b" strokeWidth={2 * unit} />}
      <circle cx={car.x} cy={car.y} r={8 * unit} fill="var(--color-race-red)" stroke="white" strokeWidth={3 * unit} />
    </svg>
  );
});
