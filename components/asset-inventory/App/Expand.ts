"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

const FOLD_MS = 320;
const DURATION_MS = 600;
const EDGE_PAD = 12;
const SKIP_PX = 6;

let scrollGen = 0;

// MARK: - Motion

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function foldMs() {
  return prefersReducedMotion() ? 0 : FOLD_MS;
}

export function useMountAfterClose(open: boolean) {
  const [mounted, setMounted] = useState(open);

  useEffect(() => {
    if (open) {
      setMounted(true);
      return;
    }
    const ms = foldMs();
    if (ms === 0) {
      setMounted(false);
      return;
    }
    const timer = window.setTimeout(() => setMounted(false), ms);
    return () => window.clearTimeout(timer);
  }, [open]);

  return open || mounted;
}

export function useFoldOpen(open: boolean) {
  const [fold, setFold] = useState(false);

  useEffect(() => {
    if (open) {
      const frame = window.requestAnimationFrame(() => setFold(true));
      return () => window.cancelAnimationFrame(frame);
    }
    setFold(false);
  }, [open]);

  return fold;
}

export function useWideList(minWidth = 860) {
  const [wide, setWide] = useState(true);

  useEffect(() => {
    const media = window.matchMedia(`(min-width: ${minWidth}px)`);
    const sync = () => setWide(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, [minWidth]);

  return wide;
}

// MARK: - Scroll into view

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function nearestScroller(el: HTMLElement): HTMLElement | Window {
  const view = el.closest(".ui-scroll-area-view");
  if (view instanceof HTMLElement) return view;

  let node: HTMLElement | null = el.parentElement;
  while (node && node !== document.body) {
    const overflowY = window.getComputedStyle(node).overflowY;
    if (overflowY === "auto" || overflowY === "scroll") return node;
    node = node.parentElement;
  }
  return window;
}

function scrollTopOf(scroller: HTMLElement | Window) {
  return scroller instanceof Window ? window.scrollY : scroller.scrollTop;
}

function setScrollTop(scroller: HTMLElement | Window, value: number) {
  if (scroller instanceof Window) {
    window.scrollTo(0, value);
    return;
  }
  scroller.scrollTop = value;
}

function viewRect(scroller: HTMLElement | Window) {
  if (scroller instanceof Window) {
    return { top: 0, bottom: window.innerHeight, height: window.innerHeight };
  }
  const rect = scroller.getBoundingClientRect();
  return { top: rect.top, bottom: rect.bottom, height: rect.height };
}

function stickyClipTop(scroller: HTMLElement | Window, viewTop: number) {
  const root = scroller instanceof Window ? document.documentElement : scroller;
  let clip = viewTop;
  for (const node of root.querySelectorAll(":scope > .sticky, thead th")) {
    if (!(node instanceof HTMLElement)) continue;
    const rect = node.getBoundingClientRect();
    if (rect.height < 1) continue;
    if (rect.top <= clip + 8 && rect.bottom > viewTop) {
      clip = Math.max(clip, rect.bottom);
    }
  }
  return clip;
}

function expandPair(el: HTMLElement) {
  const inner = el.querySelector(".inv-detail-inner, .inv-log-body-inner");
  const body = inner?.parentElement;
  if (body instanceof HTMLElement && inner instanceof HTMLElement) return { body, inner };
  return null;
}

function remainingExpand(el: HTMLElement) {
  const pair = expandPair(el);
  if (!pair) return 0;
  return Math.max(0, pair.inner.scrollHeight - pair.body.getBoundingClientRect().height);
}

function predictedBottom(el: HTMLElement) {
  const pair = expandPair(el);
  if (pair) return pair.body.getBoundingClientRect().top + pair.inner.scrollHeight;
  return el.getBoundingClientRect().bottom;
}

function maxScrollOf(scroller: HTMLElement | Window) {
  if (scroller instanceof Window) {
    const doc = document.documentElement;
    return Math.max(0, doc.scrollHeight - window.innerHeight);
  }
  return Math.max(0, scroller.scrollHeight - scroller.clientHeight);
}

function desiredScrollTop(el: HTMLElement, scroller: HTMLElement | Window, bottom: number) {
  const view = viewRect(scroller);
  const topLimit = stickyClipTop(scroller, view.top) + EDGE_PAD;
  const bottomLimit = view.bottom - EDGE_PAD;
  const elTop = el.getBoundingClientRect().top;
  const visibleH = bottomLimit - topLimit;
  const contentH = bottom - elTop;
  const current = scrollTopOf(scroller);

  let delta = 0;
  if (contentH >= visibleH) delta = elTop - topLimit;
  else if (elTop < topLimit) delta = elTop - topLimit;
  else if (bottom > bottomLimit) delta = Math.min(bottom - bottomLimit, elTop - topLimit);

  return Math.max(0, Math.min(maxScrollOf(scroller), current + delta));
}

function runScroll(el: HTMLElement, gen: number) {
  if (!el.isConnected || gen !== scrollGen) return;
  const scroller = nearestScroller(el);
  const from = scrollTopOf(scroller);
  const predicted = desiredScrollTop(el, scroller, predictedBottom(el));
  const extra = remainingExpand(el);
  if (Math.abs(predicted - from) < SKIP_PX && extra < SKIP_PX) return;

  if (prefersReducedMotion()) {
    setScrollTop(scroller, desiredScrollTop(el, scroller, el.getBoundingClientRect().bottom));
    return;
  }

  const start = performance.now();
  const tick = (now: number) => {
    if (gen !== scrollGen || !el.isConnected) return;
    const t = Math.min(1, (now - start) / DURATION_MS);
    const visual = desiredScrollTop(el, scroller, el.getBoundingClientRect().bottom);
    setScrollTop(scroller, from + (visual - from) * easeInOutCubic(t));
    if (t < 1) window.requestAnimationFrame(tick);
  };
  window.requestAnimationFrame(tick);
}

export function cancelExpandedScroll() {
  scrollGen += 1;
}

/** Slow ease to the opened block. No-op if it already fits. */
export function scrollExpandedIntoView(el: HTMLElement) {
  const gen = ++scrollGen;
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        runScroll(el, gen);
      });
    });
  });
}

/** Scrolls `ref` into view when `open` becomes true. Does nothing on collapse. */
export function useScrollOnExpand<T extends HTMLElement>(open: boolean): RefObject<T | null> {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    if (!open) return;
    const node = ref.current;
    if (node) scrollExpandedIntoView(node);
    return () => cancelExpandedScroll();
  }, [open]);

  return ref;
}
