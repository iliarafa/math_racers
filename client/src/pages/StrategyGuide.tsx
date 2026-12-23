import { Fragment, useState, type KeyboardEvent, type ReactElement } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import { ArrowRight, Check, ChevronLeft, ChevronRight, Lightbulb, Undo2 } from "lucide-react";
import { Link } from "wouter";
import { GameLayout } from "@/components/layout/GameLayout";
import { MenuSoundButton } from "@/components/MenuSoundButton";
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useGameState } from "@/lib/gameLogic";
import {
  additionExample, additionTips, bonds, divisionExample, factors, families,
  multiplicationExample, subtraction, variables, type Example, type Step,
} from "@/lib/strategyGuide";
import { playCarouselClick } from "@/lib/uiSound";
import "./Leaderboard.css";
import "./StrategyGuide.css";

const operations = [
  ["addition", "+"], ["subtraction", "−"], ["multiplication", "×"], ["division", "÷"], ["variables", "x"],
] as const;

function Equation({ problem, answer }: { problem: string; answer?: number }) {
  return (
    <div className="strategy-equation">
      {problem} <span>=</span> <strong data-hidden={answer === undefined}>{answer ?? "?"}</strong>
    </div>
  );
}

function Bond({ left, right }: { left: number; right: number }) {
  return (
    <span className="strategy-bond" aria-hidden="true">
      {left}
      <span style={{ gridTemplateColumns: `${left}fr ${right}fr` }}><i /><i /></span>
      <span>{right}</span>
    </span>
  );
}

function Diagram({ diagram, step }: { diagram: Example["diagram"]; step: number }) {
  if (diagram.kind === "bonds") return <Bond left={diagram.left} right={diagram.right} />;
  if (diagram.kind === "variable") return null;
  if (diagram.kind === "groups") {
    const { rows, columns, split } = diagram;
    return (
      <div className="strategy-dots" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }}>
        {Array.from({ length: rows * columns }, (_, index) => (
          <i key={index} data-highlight={split ? index % columns < split : Math.floor(index / columns) % 2 === 0} />
        ))}
      </div>
    );
  }

  const { start, jumps } = diagram;
  const values = [start, start + jumps[0], start + jumps[0] + jumps[1]];
  return (
    <svg className="strategy-jumps" aria-hidden="true" viewBox="0 0 260 80" textAnchor="middle">
      {jumps.map((jump, i) => (
        <g key={i} transform={`translate(${20 + i * 110} 0)`} color={i <= step ? "var(--color-race-red)" : "#acb9cd"}>
          <path d="M0 46 Q55 0 110 46" stroke="currentColor" strokeWidth="2.5" fill="none" />
          <text x="55" y="16" fill={i <= step ? "white" : "currentColor"}>{jump > 0 ? "+" : "−"}{Math.abs(jump)}</text>
        </g>
      ))}
      {values.map((value, i) => (
        <g key={i} transform={`translate(${20 + i * 110} 0)`}>
          <circle cy="46" r="5" fill={i <= step + 1 ? "var(--color-race-red)" : "#acb9cd"} />
          <text y="71" fill="white">{i <= step + 1 ? value : "?"}</text>
        </g>
      ))}
    </svg>
  );
}

function Steps({ steps, current }: { steps: Step[]; current?: number }) {
  return (
    <ol className="strategy-steps" data-count={steps.length} aria-live="polite">
      {steps.map(([instruction, calculation], i) => {
        if (current !== undefined && i > current) return null;
        return (
          <li key={i} aria-current={current === i ? "step" : undefined} data-final={i === steps.length - 1}>
            <span aria-hidden="true">{current !== undefined && i < current ? <Check size={16} /> : i + 1}</span>
            <div><p>{instruction}</p><strong>{calculation}</strong></div>
          </li>
        );
      })}
    </ol>
  );
}

function Walkthrough({ example, onClose }: { example: Example; onClose: () => void }) {
  const [step, setStep] = useState(0);
  const { method, problem, answer, steps, diagram } = example;
  const done = step === steps.length - 1;
  const solving = diagram.kind === "variable";
  const nextLabel = solving ? (step === 0 ? "Show answer" : "Check answer")
    : step === steps.length - 2 ? "Show answer" : "Next step";

  return (
    <>
      <DialogTitle>{solving ? "Find x" : method}</DialogTitle>
      <div className="strategy-problem">
        {solving ? <div className="strategy-equation">{problem}</div>
          : <Equation problem={problem} answer={done ? answer : undefined} />}
        <Diagram diagram={diagram} step={step} />
      </div>
      <Steps steps={steps} current={step} />
      <div className="strategy-actions">
        <button type="button" aria-label="Previous step" disabled={!step} onClick={() => setStep(step - 1)}>
          <Undo2 size={20} />
        </button>
        <button type="button" className="strategy-primary" onClick={done ? onClose : () => setStep(step + 1)}>
          {done ? "Back to strategy" : <>{nextLabel} <ArrowRight size={18} aria-hidden /></>}
        </button>
      </div>
    </>
  );
}

function Explanation({ example, children }: { example?: Example; children?: ReactElement }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {children ?? (
          <button type="button" className="strategy-more">
            <Lightbulb size={20} aria-hidden />
            {example ? "See the steps" : "Mental maths tips"}
            <ChevronRight size={18} aria-hidden />
          </button>
        )}
      </DialogTrigger>
      <DialogContent className="strategy-dialog" aria-describedby={undefined}>
        {example ? <Walkthrough example={example} onClose={() => setOpen(false)} /> : (
          <>
            <DialogTitle>Mental maths tips</DialogTitle>
            <Steps steps={additionTips} />
            <DialogClose className="strategy-primary">Back to strategy</DialogClose>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

type Cell = { row: number; column: number };

function Multiplication() {
  const [selected, setSelected] = useState<Cell>({ row: 7, column: 8 });
  const [hovered, setHovered] = useState<Cell | null>(null);
  const active = hovered ?? selected;
  const move = (event: KeyboardEvent<HTMLButtonElement>) => {
    const { row, column } = selected;
    const next = {
      ArrowUp: [row - 1, column], ArrowDown: [row + 1, column],
      ArrowLeft: [row, column - 1], ArrowRight: [row, column + 1],
    }[event.key];
    if (!next) return;
    event.preventDefault();
    const cell = event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(
      `[data-row="${next[0]}"][data-column="${next[1]}"]`,
    );
    if (cell) {
      setHovered(null);
      setSelected({ row: next[0], column: next[1] });
      cell.focus();
    }
  };

  return (
    <>
      <div className="strategy-answer" aria-live="polite" aria-atomic="true">
        <Equation problem={`${active.row} × ${active.column}`} answer={active.row * active.column} />
      </div>
      <div className="strategy-matrix" role="group" aria-label="Multiplication table" onPointerLeave={() => setHovered(null)}>
        <span>×</span>
        {factors.map(n => <span key={n} data-axis={active.column === n}>{n}</span>)}
        {factors.map(row => (
          <Fragment key={row}>
            <span data-axis={active.row === row}>{row}</span>
            {factors.map(column => {
              const chosen = selected.row === row && selected.column === column;
              return (
                <button key={column} type="button" tabIndex={chosen ? 0 : -1} aria-pressed={chosen}
                  aria-label={`${row} times ${column} equals ${row * column}`}
                  data-testid={`grid-cell-${row}-${column}`} data-row={row} data-column={column}
                  data-cross={active.row === row || active.column === column}
                  data-active={active.row === row && active.column === column}
                  onKeyDown={move}
                  onPointerEnter={event => { if (event.pointerType === "mouse") setHovered({ row, column }); }}
                  onClick={() => setSelected({ row, column })}>
                  {row * column}
                </button>
              );
            })}
          </Fragment>
        ))}
      </div>
      <Explanation example={multiplicationExample(selected.row, selected.column)} />
    </>
  );
}

function Addition() {
  const [bond, setBond] = useState(bonds[0]);
  return (
    <>
      <div className="strategy-intro">
        <h2>Number bonds</h2>
        <p>Choose a total, then explore a pair.</p>
      </div>
      <div className="strategy-picks" role="group" aria-label="Total">
        {bonds.map(item => (
          <button type="button" key={item.total} aria-pressed={item === bond} onClick={() => setBond(item)}>
            {item.total}
          </button>
        ))}
      </div>
      <div className="strategy-pairs">
        {bond.parts.map(left => {
          const right = bond.total - left;
          return (
            <Explanation key={left} example={additionExample(left, right)}>
              <button type="button" aria-label={`${left} plus ${right} makes ${bond.total}`}>
                <Bond left={left} right={right} />
              </button>
            </Explanation>
          );
        })}
      </div>
      <Explanation />
    </>
  );
}

function Division() {
  const [family, setFamily] = useState<(typeof families)[number]>(families[2]);
  const [a, b] = family;
  const total = a * b;
  return (
    <>
      <div className="strategy-intro">
        <h2>Fact families</h2>
        <p>Three numbers give you four facts.</p>
      </div>
      <div className="strategy-picks" role="group" aria-label="Fact family">
        {families.map(pair => (
          <button type="button" key={pair[0]} aria-pressed={pair === family} onClick={() => setFamily(pair)}>
            {pair[0] * pair[1]}
          </button>
        ))}
      </div>
      <div className="strategy-facts" aria-live="polite" aria-atomic="true">
        <Equation problem={`${total} ÷ ${b}`} answer={a} />
        <Equation problem={`${total} ÷ ${a}`} answer={b} />
        <Equation problem={`${a} × ${b}`} answer={total} />
        <Equation problem={`${b} × ${a}`} answer={total} />
      </div>
      <Explanation example={divisionExample(a, b)} />
    </>
  );
}

function Examples({ title, hint, items }: { title: string; hint: string; items: Example[] }) {
  return (
    <>
      <div className="strategy-intro"><h2>{title}</h2><p>{hint}</p></div>
      <div className="strategy-examples">
        {items.map(item => (
          <Explanation key={item.problem} example={item}>
            <button type="button">
              {item.problem} <span>{item.method}</span> <ChevronRight size={17} aria-hidden />
            </button>
          </Explanation>
        ))}
      </div>
    </>
  );
}

export default function StrategyGuide() {
  const { state, toggleSound } = useGameState();
  const [operation, setOperation] = useState("multiplication");
  const click = () => { if (state.soundEnabled) playCarouselClick(); };

  return (
    <GameLayout hideHeader lockViewport shellStyle={{ background: "var(--color-school-navy)" }}>
      <div className="tower-scroll strategy-scroll">
        <Tabs.Root className="tower strategy" value={operation} onValueChange={value => { click(); setOperation(value); }}>
          <header>
            <Link href="/garage" aria-label="Back to Garage" data-testid="button-back" onClick={click}><ChevronLeft /></Link>
            <div>
              <div className="strategy-operation">{operation}</div>
              <h1>Strategy</h1>
            </div>
            <MenuSoundButton inline enabled={state.soundEnabled} onToggle={toggleSound} />
          </header>
          <Tabs.List className="tower-modes" aria-label="Operations">
            {operations.map(([id, symbol]) => (
              <Tabs.Trigger key={id} value={id} aria-label={id} data-testid={`tab-${id}`}>{symbol}</Tabs.Trigger>
            ))}
          </Tabs.List>
          <Tabs.Content value="addition" forceMount><Addition /></Tabs.Content>
          <Tabs.Content value="subtraction">
            <Examples title="Find the difference" hint="Pick a problem to see each step." items={subtraction} />
          </Tabs.Content>
          <Tabs.Content value="multiplication" forceMount><Multiplication /></Tabs.Content>
          <Tabs.Content value="division" forceMount><Division /></Tabs.Content>
          <Tabs.Content value="variables">
            <Examples title="Find x" hint="Use the opposite operation to find x." items={variables} />
          </Tabs.Content>
        </Tabs.Root>
      </div>
    </GameLayout>
  );
}
