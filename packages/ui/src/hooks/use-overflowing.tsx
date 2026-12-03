"use client";

import * as React from "react";

/**
 * Reports whether a scroll container currently has more content than it can
 * show. Re-checks on every render of the owner and whenever the element or
 * any of its direct children resize (images loading, sections expanding).
 */
export function useOverflowing(ref: React.RefObject<HTMLElement | null>) {
  const [overflowing, setOverflowing] = React.useState(false);

  React.useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;

    const check = () => {
      setOverflowing(element.scrollHeight > element.clientHeight + 1);
    };
    check();

    const observer = new ResizeObserver(check);
    observer.observe(element);
    for (const child of Array.from(element.children)) observer.observe(child);
    return () => {
      observer.disconnect();
    };
  });

  return overflowing;
}
