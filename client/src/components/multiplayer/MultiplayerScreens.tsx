import { useEffect, useState, type ReactNode } from "react";
import { Check, ChevronLeft, ChevronRight, Copy, Flag, LogIn, Radar, SlidersHorizontal, WifiOff } from "lucide-react";
import { RaceNotice } from "@/components/RaceNotice";
import { RaceSetupCard, type SetupRowSpec } from "@/components/setup/RaceSetupCard";
import { levelRow, operationRow } from "@/components/setup/setupRows";
import { CIRCUIT_MENU_ART, MENU_CIRCUITS } from "@/lib/circuitMenuArt";
import { DRIVERS, getRaceLength, type Circuit } from "@/lib/gameLogic";
import { useStrayTapGuard } from "@/hooks/use-stray-tap-guard";
import { formatRaceTime } from "@/lib/raceReport";
import { multiplayerResults } from "@/lib/multiplayerResults";
import { CODE_LENGTH, DNF_TIME, type MultiplayerResult, type MultiplayerSetup } from "@shared/multiplayer";
import { MathRacerLogo } from "@/components/MathRacerLogo";
import trackVideo from "@assets/choose_TRACK.mp4";
import { DuelHelmets } from "./DuelHelmets";
import "./Multiplayer.css";

type ScreenProps = {
  onBack: () => void;
  error: string;
  busy: boolean;
};

function Frame({ onBack, backLabel, backId, children }: {
  onBack: () => void;
  backLabel: string;
  backId?: string;
  children: ReactNode;
}) {
  return (
    <div className="setup-screen duel-screen">
      <header>
        <button type="button" aria-label={backLabel} data-testid={backId} onClick={onBack}>
          <ChevronLeft size={22} />
        </button>
        <MathRacerLogo />
      </header>
      <main>{children}</main>
    </div>
  );
}

function Notice({ error, testId = "text-error" }: { error: string; testId?: string }) {
  return error ? <p className="duel-error" role="alert" data-testid={testId}>{error}</p> : null;
}

export function ConnectionLost({ onLeave, onPaddock }: { onLeave: () => void; onPaddock: () => void }) {
  return (
    <RaceNotice testId="multiplayer-connection-lost" label={<><WifiOff size={18} /> Multiplayer</>}
      title="Connection lost" actions={<>
        <button type="button" className="notice-primary focus-visible:outline-white focus-visible:outline-offset-2"
          autoFocus onClick={onLeave}>Leave room</button>
        <button type="button" className="notice-secondary" onClick={onPaddock}>Back to Paddock</button>
      </>}>
      <p role="alert">Check your connection, then host or join a new race.</p>
    </RaceNotice>
  );
}

export function ConfirmLeaveRace({ onStay, onLeave }: { onStay: () => void; onLeave: () => void }) {
  return (
    <RaceNotice variant="panel" testId="multiplayer-confirm-leave" label="Multiplayer" title="Leave race?"
      actions={<>
        <button type="button" className="notice-primary focus-visible:outline-white focus-visible:outline-offset-2"
          autoFocus onClick={onStay}>Keep racing</button>
        <button type="button" className="notice-secondary notice-danger shrink-0" onClick={onLeave}
          data-testid="button-confirm-leave">Leave race</button>
      </>}>
      <p>The race keeps running. If you leave, you’ll get a DNF.</p>
    </RaceNotice>
  );
}

export function MultiplayerEntrance({ service, onRetry, onChoose, onBack, error }: {
  service: "checking" | "offline" | "private" | "matching";
  onRetry: () => void;
  onChoose: (mode: "create" | "join" | "find") => void;
  onBack: () => void;
  error: string;
}) {
  return (
    <Frame onBack={onBack} backLabel="Back to Paddock" backId="button-back-home">
      <div className="duel-layout duel-entry">
        <div className="duel-hero">
          <p className="duel-caption">Head to head</p>
          <h1>Multiplayer</h1>
          <DuelHelmets />
        </div>
        <div className="duel-options">
          <Notice error={error} />
          {service === "checking" ? <p role="status">Connecting to race control…</p>
            : service === "offline" ? <>
              <p role="alert">Multiplayer is unavailable right now.</p>
              <button type="button" className="duel-action duel-primary" onClick={onRetry}>Try again</button>
            </> : <>
              {service === "matching" && (
                <button type="button" className="duel-route duel-primary duel-go" onClick={() => onChoose("find")} data-testid="button-find-rival">
                  <Radar aria-hidden /><span>Find a rival<small>Addition · 20 laps</small></span><ChevronRight size={18} aria-hidden />
                </button>
              )}
              <button type="button" className={service === "private" ? "duel-route duel-primary" : "duel-route"}
                onClick={() => onChoose("create")} data-testid="button-host-session">
                <Flag aria-hidden /><span>Host a race<small>Share a private room code</small></span><ChevronRight size={18} aria-hidden />
              </button>
              <button type="button" className="duel-route" onClick={() => onChoose("join")} data-testid="button-join-existing">
                <LogIn aria-hidden /><span>Join a race<small>Enter a friend’s code</small></span><ChevronRight size={18} aria-hidden />
              </button>
            </>}
        </div>
      </div>
    </Frame>
  );
}

export function RivalSearch({ onCancel }: { onCancel: () => void }) {
  return (
    <RaceNotice label="Multiplayer" title="Finding a rival" testId="rival-search"
      actions={<button type="button" className="notice-primary" onClick={onCancel}>Cancel search</button>}>
      <p role="status">Looking for a driver near your level. The lights start when you match.</p>
    </RaceNotice>
  );
}

export function JoinRace({ onJoin, onBack, error, busy }: ScreenProps & { onJoin: (code: string) => void }) {
  const [code, setCode] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [cursor, setCursor] = useState(0);
  const updateCode = (value: string) => {
    const next = value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, CODE_LENGTH);
    setCode(next);
    setCursor(next.length);
  };
  return (
    <Frame onBack={onBack} backLabel="Back to Multiplayer" backId="button-back-join">
      <form className="duel-layout duel-entry" onSubmit={e => {
        e.preventDefault();
        if (code.length !== CODE_LENGTH || busy) return;
        setSubmitted(code);
        onJoin(code);
      }}>
        <div className="duel-hero">
          <p className="duel-caption">Multiplayer</p>
          <h1>Join a race</h1>
          <DuelHelmets />
        </div>
        <div className="duel-options">
          <label className="duel-caption" htmlFor="room-code">Room code</label>
          <div className="duel-slots">
            {Array.from({ length: CODE_LENGTH }, (_, index) => (
              <span key={index} aria-hidden data-active={index === cursor}>{code[index]}</span>
            ))}
            <input id="room-code" data-testid="input-room-code" autoCapitalize="characters" maxLength={CODE_LENGTH}
              autoComplete="off" spellCheck={false} disabled={busy} value={code}
              onSelect={e => setCursor(e.currentTarget.selectionStart ?? 0)}
              onFocus={e => { if (code.length === CODE_LENGTH) e.currentTarget.select(); }}
              onChange={e => updateCode(e.target.value)}
              onPaste={e => {
                e.preventDefault();
                updateCode(e.clipboardData.getData("text"));
              }} />
          </div>
          <Notice error={code === submitted ? error : ""} testId="text-error-join" />
          <button className="duel-action duel-primary" disabled={busy || code.length !== CODE_LENGTH} data-testid="button-join-room">
            {busy ? "Joining…" : "Join race"}
          </button>
        </div>
      </form>
    </Frame>
  );
}

export function HostSetup({ initial, editing, simMode, soundEnabled, busy, error, onSave, onBack }: ScreenProps & {
  initial: MultiplayerSetup;
  editing: boolean;
  simMode: boolean;
  soundEnabled: boolean;
  onSave: (setup: MultiplayerSetup) => void;
}) {
  // Edits stay local until Save. Cancelling never changes the guest's Ready state.
  const [draft, setDraft] = useState(initial);
  const change = (patch: Partial<MultiplayerSetup>) => setDraft(prev => ({ ...prev, ...patch }));
  const circuit = MENU_CIRCUITS.find(c => c.id === draft.circuitId) ?? MENU_CIRCUITS[0];
  const art = CIRCUIT_MENU_ART[circuit.id];
  const rows: SetupRowSpec[] = [
    {
      id: "track", label: "Track", selectedId: circuit.id,
      options: MENU_CIRCUITS.map(c => ({ id: c.id, label: c.name })),
      onSelect: circuitId => change({ circuitId, raceLength: getRaceLength(circuitId, simMode) }),
    },
    operationRow(draft.operation, operation => change({ operation })),
    levelRow(draft.difficultyMode, draft.lockedDifficulty, opt =>
      change({ difficultyMode: opt.mode, lockedDifficulty: opt.locked ?? draft.lockedDifficulty })),
    {
      id: "power-ups", label: "Power-ups", selectedId: draft.powerUpsEnabled ? "on" : "off",
      options: [{ id: "off", label: "Off" }, { id: "on", label: "On" }],
      onSelect: id => change({ powerUpsEnabled: id === "on" }),
    },
  ];

  return (
    <RaceSetupCard screen={{ video: trackVideo, onBack, backLabel: editing ? "Back to room" : "Back to Multiplayer", backTestId: "button-back-create" }}
      motionKey="mp-setup-card" testId="mp-setup-card"
      header={{ eyebrow: "Multiplayer · Host", title: circuit.name, flagSrc: art?.flag }}
      mapImageSrc={art?.image} invertMap={art?.invert ?? true} rows={rows} soundEnabled={soundEnabled}
      start={{
        startsRace: false,
        label: busy ? (editing ? "Saving…" : "Creating…") : (editing ? "Save setup" : "Create room"),
        testId: editing ? "button-save-setup" : "button-create-room", onStart: () => onSave(draft), disabled: busy,
      }}>
      <Notice error={error} />
    </RaceSetupCard>
  );
}

function DriverRow({ name, mine, status, ready }: { name: string; mine: boolean; status: string; ready?: boolean }) {
  return (
    <div className="duel-driver" data-mine={mine}>
      <span><b title={name}>{name}</b>{mine && <small>You</small>}</span>
      <strong data-ready={ready}>{status}</strong>
    </div>
  );
}

export function MultiplayerLobby({ host, name, opponent, connected, ready, code, circuit, setup, busy, error,
  onBack, onEdit, onReady, onStart }: ScreenProps & {
  host: boolean;
  name: string;
  opponent: string;
  connected: boolean;
  ready: boolean;
  code: string;
  circuit: Circuit;
  setup: MultiplayerSetup;
  onEdit: () => void;
  onReady: (ready: boolean) => void;
  onStart: () => void;
}) {
  const [copyStatus, setCopyStatus] = useState("");
  useEffect(() => {
    if (!copyStatus) return;
    const timer = window.setTimeout(() => setCopyStatus(""), 2300);
    return () => window.clearTimeout(timer);
  }, [copyStatus]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopyStatus("Code copied.");
    } catch {
      setCopyStatus("Select the room code to copy it.");
    }
  };
  const art = CIRCUIT_MENU_ART[circuit.id];
  const level = setup.difficultyMode === "adaptive" ? "Adaptive" : DRIVERS.find(d => d.difficulty === setup.lockedDifficulty)?.name;
  const hint = !connected ? host ? "Share this code with your rival." : "Connecting to host…"
    : ready ? host ? "Both drivers are ready." : "Waiting for the host to start."
    : host ? "Waiting for your rival to get ready." : "Check the setup before you race.";
  return (
    <Frame onBack={onBack} backLabel="Leave room">
      <div className="duel-layout duel-room" data-testid="multiplayer-lobby">
        <div className="duel-hero">
          <p className="duel-caption">Room code</p>
          <div className="duel-code">
            <h1 data-testid="room-code">{code}</h1>
            <button type="button" aria-label="Copy room code" onClick={copy}>
              {copyStatus === "Code copied." ? <Check size={18} /> : <Copy size={18} />}
            </button>
          </div>
          {error ? <Notice error={error} /> : <p role="status">{copyStatus || hint}</p>}
          <div className="duel-grid" aria-live="polite">
            <DriverRow name={host ? name : opponent} mine={host} status="Host" />
            <DriverRow name={host ? opponent || "Open seat" : name} mine={!host} ready={ready}
              status={ready ? "Ready" : connected ? "Guest" : "Waiting"} />
          </div>
        </div>
        <div className="duel-options">
          <div className="duel-brief" aria-live="polite">
            <h2>{circuit.name}</h2>
            <p>{setup.operation} · {level} · Power-ups {setup.powerUpsEnabled ? "on" : "off"}</p>
            {art && <img src={art.image} style={art.invert ? { filter: "invert(1)" } : undefined} alt="" />}
          </div>
          {error && !connected ? (
            <button type="button" className="duel-action duel-primary" onClick={onBack}>Leave room</button>
          ) : host ? (
            <>
              <button type="button" className="duel-action duel-primary duel-go" data-testid="button-start-race"
                disabled={busy || !connected || !ready} onClick={onStart}>Start race</button>
              <button type="button" className="duel-minor" disabled={busy} onClick={onEdit} data-testid="button-edit-setup">
                <SlidersHorizontal size={17} aria-hidden /> Edit setup
              </button>
            </>
          ) : (
            <>
              <button type="button" className="duel-action duel-primary" data-testid="button-guest-ready" disabled={!connected}
                aria-pressed={ready} onClick={() => onReady(!ready)}>{ready ? "Cancel ready" : "Ready"}</button>
              <button type="button" className="duel-minor" onClick={onBack}>Leave room</button>
            </>
          )}
        </div>
      </div>
    </Frame>
  );
}

export function MultiplayerResults({ result, playerId, host, autoStartRematch, opponent, circuit, operation, level,
  error, busy, onAgain, onBack }: ScreenProps & {
  result: MultiplayerResult | null;
  playerId: string;
  host: boolean;
  opponent: string;
  circuit: string;
  operation: string;
  level: string;
  autoStartRematch: boolean;
  onAgain: () => void;
}) {
  const armed = useStrayTapGuard();
  const leave = () => { if (armed()) onBack(); };
  const standings = result && multiplayerResults(result, host, playerId, opponent);
  return (
    <Frame onBack={leave} backLabel="Leave room">
      <div className="duel-layout duel-results" data-testid="multiplayer-results">
        <div className="duel-hero" role="status">
          <p className="duel-caption">{circuit} · {operation} · {level}</p>
          <h1 className={standings ? "duel-position" : ""}>{standings?.position ?? "Finished"}</h1>
          <p>{standings?.summary ?? "Waiting for your rival to finish…"}</p>
          {standings?.won && <p className="duel-reward">+100 Pit Coins</p>}
        </div>
        <div className="duel-options">
          {standings && (
            <table aria-label="Race standings">
              <thead><tr><th>Pos</th><th>Driver</th><th>Misses</th><th>Time</th></tr></thead>
              <tbody>
                {standings.rows.map((row, index) => (
                  <tr key={index} data-mine={row.mine}>
                    <td>{row.time === DNF_TIME ? "–" : `P${index + 1}`}</td><th scope="row" title={row.driver}>{row.driver}</th><td>{row.mistakes}</td>
                    <td>{row.time === DNF_TIME ? "DNF" : formatRaceTime(row.time)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {(!standings || !standings.rows.some(row => !row.mine && row.time === DNF_TIME)) && <Notice error={error} />}
          {standings && !error && (
            <button className={autoStartRematch ? "duel-action duel-primary duel-go" : "duel-action duel-primary"}
              disabled={busy} onClick={() => { if (armed()) onAgain(); }}
              data-testid="button-race-again">{busy ? "Waiting for rival…" : "Race again"}</button>
          )}
          <button className={standings && error ? "duel-action duel-primary" : "duel-minor"} onClick={leave}>Leave room</button>
        </div>
      </div>
    </Frame>
  );
}
