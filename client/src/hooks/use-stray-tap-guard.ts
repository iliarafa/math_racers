import { useCallback, useLayoutEffect, useRef } from "react";
import { armedSince } from "@/lib/raceReport";

/**
 * The finish screen's stray-tap guard for a dialog that opens over it (name prompt, trophy
 * splash). The returned check is false for `FINISH_TIMING.buttonGuardMs` after `shown` turns
 * true, so the second tap of a burst, or an iOS ghost click, cannot press one of the dialog's
 * buttons. Check it in the buttons' click handlers only: typing into a field is never guarded.
 */
export function useStrayTapGuard(shown = true): () => boolean {
  const shownAtRef = useRef<number | null>(null);
  // A layout effect, so the time is stamped in the commit that shows the dialog, before any click.
  useLayoutEffect(() => {
    shownAtRef.current = shown ? performance.now() : null;
  }, [shown]);
  return useCallback(() => armedSince(shownAtRef.current, performance.now()), []);
}
