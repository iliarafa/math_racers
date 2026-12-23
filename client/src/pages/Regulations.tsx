import { useLayoutEffect, useRef, useState } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import { Calculator, ChevronLeft, ChevronRight, Route } from "lucide-react";
import { Link, useLocation } from "wouter";
import { useHistoryState } from "wouter/use-browser-location";
import { MenuSoundButton } from "@/components/MenuSoundButton";
import { GameLayout } from "@/components/layout/GameLayout";
import { useGameState } from "@/lib/gameLogic";
import { categories, multipliers, rules, type Category, type Topic } from "@/lib/regulations";
import { CURRENT_SEASON } from "@/lib/seasonCalendar";
import { playCarouselClick } from "@/lib/uiSound";
import "./Leaderboard.css";
import "./Regulations.css";

const tabs = Object.keys(categories) as Category[];
const sectorColours = ["#c18aff", "#50e398", "var(--color-school-yellow)", "#ff707b"];
type RuleView = { topic: Topic; scores?: boolean };

function categoryFor(topic: Topic) {
  return tabs.find(tab => categories[tab].some(id => id === topic))!;
}

function RuleList({ category, select, open }: {
  category: Category;
  select: (tab: Category) => void;
  open: (topic: Topic) => void;
}) {
  return (
    <Tabs.Root value={category} onValueChange={tab => select(tab as Category)} className="rule-list">
      <Tabs.List className="tower-modes" aria-label="Regulation categories">
        {tabs.map(tab => (
          <Tabs.Trigger key={tab} value={tab} data-testid={`tab-${tab.toLowerCase()}`}>{tab}</Tabs.Trigger>
        ))}
      </Tabs.List>
      {tabs.map(tab => (
        <Tabs.Content key={tab} value={tab} className="rule-rows" data-category={tab} tabIndex={-1}>
          {categories[tab].map(topic => {
            const { title, caption, metric } = rules[topic];
            return (
              <button key={topic} type="button" className="rule-row" onClick={() => open(topic)}
                id={`rule-${topic}`} data-testid={`rule-${topic}`}>
                <span><strong>{title}</strong><small>{caption}</small></span>
                {topic === "sectors" ? (
                  <span className="rule-swatches" role="img" aria-label={metric}>
                    {sectorColours.map(color => <i key={color} style={{ background: color }} />)}
                  </span>
                ) : <b>{metric}</b>}
                <ChevronRight size={17} aria-hidden />
              </button>
            );
          })}
        </Tabs.Content>
      ))}
    </Tabs.Root>
  );
}

function Multipliers({ back }: { back: () => void }) {
  return (
    <section className="rule-body" aria-labelledby="rule-question">
      <h2 id="rule-question" tabIndex={-1} className="outline-none">Difficulty multipliers</h2>
      <div className="rule-scores">
        <dl>
          {multipliers.map(([name, factor]) => (
            <div key={name}><dt>{name}</dt><dd>{factor}</dd></div>
          ))}
        </dl>
        <p>Multiply your laps per second by your accuracy, the level multiplier and 1,000. Scores are capped at 100,000 points.</p>
      </div>
      <button type="button" className="rule-return" onClick={back}>
        <ChevronLeft size={19} aria-hidden /> Back to rule
      </button>
    </section>
  );
}

function RuleDetail({ topic, follow }: { topic: Topic; follow: (next: Topic | "scores") => void }) {
  const { question, steps, related } = rules[topic];
  const scores = related === "scores";
  const Icon = scores ? Calculator : Route;
  return (
    <article className="rule-body" aria-labelledby="rule-question">
      <h2 id="rule-question">{question}</h2>
      <ol className="rule-steps">
        {steps.map(([title, text], index) => (
          <li key={title}>
            {topic === "sectors"
              ? <span aria-hidden className="rule-colour" style={{ background: sectorColours[index] }} />
              : <span aria-hidden className="rule-count">{index + 1}</span>}
            <div><h3>{title}</h3><p>{text}</p></div>
          </li>
        ))}
      </ol>
      <button type="button" className="rule-next" id="rule-next" data-testid="rule-next"
        onClick={() => follow(related)}>
        <Icon size={19} aria-hidden />
        {scores ? "Difficulty multipliers" : <span><span className="sr-only">Related rule, </span>{rules[related].title}</span>}
        <ChevronRight size={19} aria-hidden />
      </button>
    </article>
  );
}

export default function Regulations() {
  const { state, toggleSound } = useGameState();
  const [, navigate] = useLocation();
  const view = useHistoryState<{ regulations?: RuleView } | null>()?.regulations;
  const [category, setCategory] = useState<Category>(() => view ? categoryFor(view.topic) : "Modes");
  const previous = useRef(view);
  const heading = useRef<HTMLHeadingElement>(null);
  const title = view ? rules[view.topic].title : "Regulations";
  const click = () => { if (state.soundEnabled) playCarouselClick(); };

  // A related rule replaces the current rule so Back always reaches the list in one tap.
  const show = (next: RuleView, replace = false) => {
    click();
    navigate("/regulations", { replace, state: { regulations: next } });
  };
  const back = () => { click(); window.history.back(); };

  useLayoutEffect(() => {
    const last = previous.current;
    previous.current = view;
    if (view === last) return;
    if (view) setCategory(categoryFor(view.topic));
    const target = !view && last ? document.getElementById(`rule-${last.topic}`)
      : view?.scores ? document.getElementById("rule-question")
      : last?.scores ? document.getElementById("rule-next") : heading.current;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "nearest" });
  }, [view]);

  return (
    <GameLayout hideHeader lockViewport shellStyle={{ background: "var(--color-school-navy)" }}>
      <div className="tower-scroll regulations-scroll">
        <div className="tower regulations" data-testid="regulations">
          <header>
            {view ? (
              <button type="button" aria-label={view.scores ? "Back to rule" : "Back to regulations"}
                data-testid="button-back" onClick={back}><ChevronLeft aria-hidden /></button>
            ) : (
              <Link href="/garage" aria-label="Back to Garage" data-testid="button-back" onClick={click}>
                <ChevronLeft aria-hidden />
              </Link>
            )}
            <div>
              <div className="rule-eyebrow">{view ? "Regulations" : `${CURRENT_SEASON} Season`}</div>
              <h1 ref={heading} tabIndex={-1} data-long={title.length > 13}>{title}</h1>
            </div>
            <MenuSoundButton inline enabled={state.soundEnabled} onToggle={toggleSound} />
          </header>
          {!view ? (
            <RuleList category={category} select={tab => { click(); setCategory(tab); }} open={topic => show({ topic })} />
          ) : view.scores ? (
            <Multipliers back={back} />
          ) : (
            <RuleDetail key={view.topic} topic={view.topic}
              follow={next => next === "scores" ? show({ topic: view.topic, scores: true }) : show({ topic: next }, true)} />
          )}
        </div>
      </div>
    </GameLayout>
  );
}
