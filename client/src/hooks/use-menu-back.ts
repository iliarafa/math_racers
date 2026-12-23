import { useLocation } from "wouter";
import { useHistoryState } from "wouter/use-browser-location";
import { DRIVER_STANDINGS, REGIONAL_CUPS } from "@/lib/modeNames";

const menus = {
  paddock: "Paddock",
  season: "Season",
  school: "Driving School",
  map: "Season Map",
  trophies: "Trophies",
  garage: "Garage",
  standings: DRIVER_STANDINGS,
  cups: REGIONAL_CUPS,
};

/** Follow the actual in-app entry when one exists. A bookmark has no parent to pop. */
export function useMenuBack(fallback = "/hub", fallbackName = "Paddock") {
  const [, navigate] = useLocation();
  const entry = useHistoryState<{ from?: keyof typeof menus } | null>();
  const from = entry?.from;
  const hasParent = from && Object.hasOwn(menus, from) && window.history.length > 1;
  return {
    from,
    backLabel: `Back to ${hasParent ? menus[from] : fallbackName}`,
    onBack: () => {
      if (hasParent) window.history.back();
      else navigate(fallback, { replace: true });
    },
  };
}
