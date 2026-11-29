/**
 * What scrolls goes back to its top when the place it shows changes: another page, another tab of a page, another
 * step of the setup. The dashboard's pages all scroll one element, which kept where it was: a list scrolled down,
 * then a row pressed, opened that row's page at the same depth, its heading and its first fields above the window.
 *
 * Not on arrival: the first place is drawn where the browser put it. Before the paint, so the page is never seen at
 * the old depth first.
 */

import { useLayoutEffect, useRef } from "react";

export function useTopOnChange(scroller: HTMLElement | "window" | null, place: string): void {
  const last = useRef(place);
  useLayoutEffect(() => {
    if (last.current === place) return;
    last.current = place;
    if (scroller === "window") window.scrollTo(0, 0);
    else if (scroller) scroller.scrollTop = 0;
  }, [scroller, place]);
}
