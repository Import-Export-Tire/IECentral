"use client";

import { ReactNode, useLayoutEffect, useRef } from "react";
import { OverlayScrollTrack, useOverlayThumb } from "./overlayScroll";

export default function ScrollArea({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  const viewRef = useRef<HTMLDivElement>(null);
  const { thumb, syncThumb } = useOverlayThumb(viewRef);

  useLayoutEffect(() => {
    const el = viewRef.current;
    if (!el) return;
    syncThumb();
    const observer = new ResizeObserver(syncThumb);
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return () => observer.disconnect();
  }, [syncThumb, children]);

  return (
    <div className={`ui-scroll-area ${className}`.trim()}>
      <div
        ref={viewRef}
        className="ui-scroll ui-scroll-overlay ui-scroll-area-view"
        onScroll={syncThumb}
      >
        {children}
      </div>
      <OverlayScrollTrack viewRef={viewRef} thumb={thumb} />
    </div>
  );
}
