import { countMastered, summarizeByOperation, type FactStats } from "@/lib/factMastery";

const OPERATIONS = ['Addition', 'Subtraction', 'Multiplication', 'Division', 'Variables'];

export function GrowthPanel({ factStats }: { factStats: FactStats }) {
  const summary = summarizeByOperation(factStats);
  const rows = OPERATIONS.filter(op => summary[op]);
  const count = countMastered(factStats);

  if (!rows.length) {
    return (
      <p className="my-auto text-sm text-white/75 text-center" data-testid="growth-empty">
        Race to start tracking the facts you know.
      </p>
    );
  }

  return (
    <div data-testid="growth-panel">
      <div className="cabinet-meta">
        <span><strong data-testid="growth-mastered">{count}</strong> {count === 1 ? "fact" : "facts"} mastered</span>
      </div>
      <div className="grid gap-5">
        {rows.map(op => {
          const { mastered, learning } = summary[op];
          const total = mastered + learning;
          return (
            <div key={op} data-testid={`growth-${op}`}>
              <div className="flex justify-between text-sm mb-2">
                <span>{op}</span>
                <span className="text-white/75">{mastered} / {total}</span>
              </div>
              <div className="h-1.5 rounded-full bg-school-panel overflow-hidden">
                <div className="h-full bg-[#56edb3]" style={{ width: `${100 * mastered / total}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
