import { useState, useEffect, useRef, lazy, Suspense } from "react";
import { Switch, Route, Redirect, useLocation, useSearch } from "wouter";
import { useHistoryState } from "wouter/use-browser-location";
import { raceBehindBoard, type RaceBoardState } from "@/lib/leaderboardRules";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import ErrorBoundary from "@/components/ErrorBoundary";
import { PurchaseProvider } from "@/contexts/PurchaseContext";
import { useGameState } from "@/lib/gameLogic";
import { isMenuMusicRoute } from "@/lib/menuMusic";
import { MenuSoundButton } from "@/components/MenuSoundButton";
import { initSuperlicenceCelebration } from "@/lib/drivingSchoolLicence";
import { applyPageMeta } from "@/lib/webMeta";
import { Analytics } from "@vercel/analytics/react";
import { Capacitor } from "@capacitor/core";

// Decide once, before any page renders, whether the Superlicence splash is still owed.
initSuperlicenceCelebration();
import laneRacerMusic from "@assets/laneracer3.mp3";
import backgroundVideo from "@assets/background.mp4";
import NotFound from "@/pages/not-found";
import Welcome from "@/pages/Welcome";
import FirstLap from "@/pages/FirstLap";
import Game from "@/pages/Game";
import Garage from "@/pages/Garage";
import PrivacyPolicy from "@/pages/PrivacyPolicy";
import StrategyGuide from "@/pages/StrategyGuide";
import ReactionTest from "@/pages/ReactionTest";
import Multiplayer from "@/pages/Multiplayer";
import Regulations from "@/pages/Regulations";
import RacerLog from "@/pages/RacerLog";
import Leaderboard from "@/pages/Leaderboard";
import LaneRacer from "@/pages/LaneRacer";
import Hub from "@/pages/Hub";
import DevCircuitMaps from "@/pages/DevCircuitMaps";
import DrivingSchool from "@/pages/DrivingSchool";
import TrophyCabinet from "@/pages/TrophyCabinet";
import SeasonMap from "@/pages/SeasonMap";
import Championship from "@/pages/Championship";

// DEV-only preview of the race finish; the production build drops the page entirely.
const DevFinish = import.meta.env.DEV ? lazy(() => import("@/pages/DevFinish")) : null;

function Router() {
  // Keep the active Game mounted for a leaderboard detour. A direct link has no race to restore.
  const [path] = useLocation();
  const origin = raceBehindBoard(path, useHistoryState<RaceBoardState | null>());
  return (
    <Switch location={origin?.path ?? path}>
      <Route path="/" component={Welcome} />
      <Route path="/first-lap" component={FirstLap} />
      <Route path="/hub" component={Hub} />
      <Route path="/dev/circuit-maps" component={DevCircuitMaps} />
      <Route path="/game/:mode"><Game boardOrigin={origin} /></Route>
      <Route path="/game"><Game boardOrigin={origin} /></Route>
      <Route path="/championship" component={Championship} />
      <Route path="/garage" component={Garage} />
      <Route path="/privacy" component={PrivacyPolicy} />
      <Route path="/strategy" component={StrategyGuide} />
      {/* The Weekend Briefing was retired in 1.4.0; old links land on the Season Map. */}
      <Route path="/grand-prix"><Redirect to="/map" replace /></Route>
      <Route path="/driving-school" component={DrivingSchool} />
      <Route path="/reaction" component={ReactionTest} />
      <Route path="/multiplayer" component={Multiplayer} />
      <Route path="/regulations" component={Regulations} />
      <Route path="/racer-log" component={RacerLog} />
      <Route path="/trophies" component={TrophyCabinet} />
      <Route path="/map" component={SeasonMap} />
      <Route path="/leaderboard"><Leaderboard /></Route>
      <Route path="/lane-racer" component={LaneRacer} />
      {DevFinish && <Route path="/dev/finish"><Suspense fallback={null}><DevFinish /></Suspense></Route>}
      <Route component={NotFound} />
    </Switch>
  );
}

// Race setups play their own track footage.
const VIDEO_ROUTES = ['/hub', '/lane-racer'];

function PersistentVideo() {
  const [location] = useLocation();
  const [isRacing, setIsRacing] = useState(false);
  // Driving School view (inside /hub) has no footage.
  const [isSchoolView, setIsSchoolView] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const handler = (e: Event) => setIsRacing((e as CustomEvent).detail.racing);
    window.addEventListener('racingStateChange', handler);
    return () => window.removeEventListener('racingStateChange', handler);
  }, []);

  useEffect(() => {
    const handler = (e: Event) => setIsSchoolView((e as CustomEvent).detail.school);
    window.addEventListener('hubSchoolViewChange', handler);
    return () => window.removeEventListener('hubSchoolViewChange', handler);
  }, []);

  const visible = VIDEO_ROUTES.includes(location) && !isRacing;
  const videoPlaying = visible && !isSchoolView;

  useEffect(() => {
    if (!videoRef.current) return;
    if (videoPlaying) {
      videoRef.current.play().catch(() => {});
    } else {
      videoRef.current.pause();
    }
  }, [videoPlaying]);

  return (
    <div className={`menu-backdrop fixed inset-0 z-0 ${visible ? '' : 'hidden'}`}>
      <video
        ref={videoRef}
        autoPlay
        loop
        muted
        playsInline
        aria-hidden="true"
        className={videoPlaying ? '' : 'hidden'}
      >
        <source src={backgroundVideo} type="video/mp4" />
      </video>
    </div>
  );
}

function MenuMusic() {
  const [location] = useLocation();
  const { state, toggleSound } = useGameState();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [userInteracted, setUserInteracted] = useState(false);
  const [isRacing, setIsRacing] = useState(false);
  // Single-player race controls occupy the same corner as the mute button.
  const [hideToggle, setHideToggle] = useState(false);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      setIsRacing(detail.racing);
      setHideToggle(Boolean(detail.hideSoundToggle));
    };
    window.addEventListener('racingStateChange', handler);
    return () => window.removeEventListener('racingStateChange', handler);
  }, []);

  useEffect(() => {
    const audio = new Audio(laneRacerMusic);
    audio.loop = true;
    audioRef.current = audio;
    return () => { audio.pause(); audio.currentTime = 0; audioRef.current = null; };
  }, []);

  useEffect(() => {
    const handler = () => setUserInteracted(true);
    window.addEventListener('touchstart', handler, { once: true });
    window.addEventListener('click', handler, { once: true });
    return () => { window.removeEventListener('touchstart', handler); window.removeEventListener('click', handler); };
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const isMenu = isMenuMusicRoute(location);
    if (isMenu && state.soundEnabled && userInteracted && !isRacing) {
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }, [location, state.soundEnabled, userInteracted, isRacing]);

  // These screens position sound in their own headers or settings.
  if (hideToggle || ['/', '/first-lap', '/garage', '/hub', '/championship', '/map', '/racer-log', '/strategy', '/regulations'].includes(location)) return null;

  // Match the setup header's Back control until the starting lights take over.
  const inSetup = !isRacing && ['/game', '/game/grand-prix', '/game/free-practice', '/game/quick-race', '/lane-racer', '/multiplayer'].includes(location);
  const toggleColor = inSetup ? 'text-[#c3cede]'
    : location === '/driving-school' || location === '/reaction' ? 'text-white opacity-70'
    : location === '/multiplayer' ? 'text-white mix-blend-difference opacity-50'
    : 'text-white opacity-30';
  return <MenuSoundButton enabled={state.soundEnabled} onToggle={toggleSound} color={toggleColor} />;
}

/** Browser tab title and toolbar tint per route; a no-op inside the native app. */
function WebMeta() {
  const [location] = useLocation();
  const search = useSearch();
  useEffect(() => {
    applyPageMeta(search ? `${location}?${search}` : location);
  }, [location, search]);
  return null;
}

/**
 * Vercel Web Analytics runs in browser builds only. The iPhone/iPad app is a kids'
 * app, where Apple restricts third-party analytics, and it has no `/_vercel/insights`
 * endpoint to send to anyway.
 */
const WEB_ANALYTICS = !Capacitor.isNativePlatform();

function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <PurchaseProvider>
          <TooltipProvider>
            <WebMeta />
            <Toaster />
            <MenuMusic />
            <PersistentVideo />
            <Router />
            {WEB_ANALYTICS && <Analytics />}
          </TooltipProvider>
        </PurchaseProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
