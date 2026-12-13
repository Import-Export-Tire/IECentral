"use client";

import { PointerEvent, RefObject, useCallback, useRef, useState } from "react";

export const OVERLAY_SCROLL_INSET = 8;

export function useOverlayThumb(viewRef: RefObject<HTMLElement | null>) {
  const [thumb, setThumb] = useState({ top: 0, height: 0, visible: false });

  const syncThumb = useCallback(() => {
    const el = viewRef.current;
    if (!el) return;
    const { scrollTop, scrollHeight, clientHeight } = el;
    const visible = scrollHeight > clientHeight + 2;
    if (!visible) {
      setThumb((current) => (current.visible ? { top: 0, height: 0, visible: false } : current));
      return;
    }
    const track = Math.max(0, clientHeight - OVERLAY_SCROLL_INSET * 2);
    const height = Math.max(36, (clientHeight / scrollHeight) * track);
    const maxTop = Math.max(0, track - height);
    const ratio = scrollHeight === clientHeight ? 0 : scrollTop / (scrollHeight - clientHeight);
    setThumb({ top: OVERLAY_SCROLL_INSET + ratio * maxTop, height, visible: true });
  }, [viewRef]);

  return { thumb, syncThumb };
}

export function OverlayScrollTrack({
  viewRef,
  thumb,
}: {
  viewRef: RefObject<HTMLElement | null>;
  thumb: { top: number; height: number; visible: boolean };
}) {
  const drag = useRef<{ grab: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  if (!thumb.visible) return null;

  const metrics = () => {
    const el = viewRef.current;
    if (!el) return null;
    const { scrollHeight, clientHeight } = el;
    const inset = OVERLAY_SCROLL_INSET;
    const track = Math.max(0, clientHeight - inset * 2);
    const height = Math.max(36, (clientHeight / scrollHeight) * track);
    const maxTop = Math.max(0, track - height);
    return { el, inset, height, maxTop, scrollHeight, clientHeight };
  };

  const scrollToClientY = (clientY: number, grab: number) => {
    const m = metrics();
    if (!m) return;
    let top = clientY - m.el.getBoundingClientRect().top - grab;
    top = Math.max(m.inset, Math.min(m.inset + m.maxTop, top));
    const ratio = m.maxTop <= 0 ? 0 : (top - m.inset) / m.maxTop;
    m.el.scrollTop = ratio * (m.scrollHeight - m.clientHeight);
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const m = metrics();
    if (!m) return;
    const y = event.clientY - m.el.getBoundingClientRect().top;
    const onThumb = y >= thumb.top && y <= thumb.top + thumb.height;
    const grab = onThumb ? y - thumb.top : thumb.height / 2;
    drag.current = { grab };
    setDragging(true);
    if (!onThumb) scrollToClientY(event.clientY, grab);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    event.preventDefault();
    scrollToClientY(event.clientY, drag.current.grab);
  };

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    drag.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  return (
    <div
      className={`ui-scroll-track${dragging ? " is-dragging" : ""}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <div className="ui-scroll-thumb" style={{ top: thumb.top, height: thumb.height }} />
    </div>
  );
}
