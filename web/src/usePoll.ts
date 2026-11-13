import { useEffect, useRef } from "react";

/** Calls fn every `ms` while the page is visible, and once when it becomes visible again (step 11: 5-second refresh).
 *  A hidden tab or a closed app does no requests; push notifications cover that case. */
export function usePoll(fn: () => void, ms = 5000) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    const run = () => { if (document.visibilityState === "visible") ref.current(); };
    const id = setInterval(run, ms);
    document.addEventListener("visibilitychange", run);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", run); };
  }, [ms]);
}
