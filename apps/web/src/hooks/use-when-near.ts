import { useEffect, useEffectEvent, useState } from "react";

/** How far below the screen an element is still "near": about a batch of rows. */
const REACH = "0px 0px 400px 0px";

/**
 * Calls `onNear` when the element this is given to comes near the bottom of
 * the screen, and again after each `turn` for as long as it stays there:
 * the way a list shows more of itself as the reader scrolls towards its
 * end. Give the returned function to the element as its `ref`.
 *
 * Where the browser cannot watch an element this does nothing, so whatever
 * it triggers needs a button as well.
 */
export function useWhenNear(onNear: () => void, turn: unknown) {
  const [element, setElement] = useState<Element | null>(null);
  const near = useEffectEvent(onNear);

  useEffect(() => {
    if (!element || typeof IntersectionObserver === "undefined") return;
    // A new watch reports where the element is now, so a `turn` that left
    // it on screen (a short batch, a tall window) asks again.
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) near();
      },
      { rootMargin: REACH }
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [element, turn]);

  return setElement;
}
