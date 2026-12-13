"use client";

import { useEffect, useRef, type RefObject } from "react";

const DURATION_MS = 600;
const EDGE_PAD = 12;
const SKIP_PX = 6;

let scrollGen = 0;

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function nearestScrollParent(el: HTMLElement): HTMLElement | Window {
  const vaultMain = el.closest(".vault-ui")?.querySelector("main");
  if (vaultMain instanceof HTMLElement) return vaultMain;

  let node: HTMLElement | null = el.parentElement;
  while (node && node !== document.body) {
    const style = window.getComputedStyle(node);
    const overflowY = style.overflowY;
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
  for (const node of root.querySelectorAll(":scope > .sticky")) {
    if (!(node instanceof HTMLElement)) continue;
    const rect = node.getBoundingClientRect();
    if (rect.height < 1) continue;
    if (rect.top <= clip + 8 && rect.bottom > viewTop) {
      clip = Math.max(clip, rect.bottom);
    }
  }
  return clip;
}

function remainingExpand(el: HTMLElement) {
  const body = el.querySelector(":scope > .vault-section-body");
  const inner = body?.querySelector(":scope > .vault-section-body-inner");
  if (body instanceof HTMLElement && inner instanceof HTMLElement) {
    return Math.max(0, inner.scrollHeight - body.getBoundingClientRect().height);
  }
  return 0;
}

function maxScrollOf(scroller: HTMLElement | Window) {
  if (scroller instanceof Window) {
    const doc = document.documentElement;
    return Math.max(0, doc.scrollHeight - window.innerHeight);
  }
  return Math.max(0, scroller.scrollHeight - scroller.clientHeight);
}

function predictedBottom(el: HTMLElement) {
  const body = el.querySelector(":scope > .vault-section-body");
  const inner = body?.querySelector(":scope > .vault-section-body-inner");
  if (body instanceof HTMLElement && inner instanceof HTMLElement) {
    return body.getBoundingClientRect().top + inner.scrollHeight;
  }
  return el.getBoundingClientRect().bottom;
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
  if (contentH >= visibleH) {
    delta = elTop - topLimit;
  } else if (elTop < topLimit) {
    delta = elTop - topLimit;
  } else if (bottom > bottomLimit) {
    delta = Math.min(bottom - bottomLimit, elTop - topLimit);
  }

  return Math.max(0, Math.min(maxScrollOf(scroller), current + delta));
}

function runScroll(el: HTMLElement, gen: number) {
  if (!el.isConnected || gen !== scrollGen) return;
  const scroller = nearestScrollParent(el);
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
    const next = from + (visual - from) * easeInOutCubic(t);
    setScrollTop(scroller, next);
    if (t < 1) window.requestAnimationFrame(tick);
  };

  window.requestAnimationFrame(tick);
}

export function cancelExpandedScroll() {
  scrollGen += 1;
}

export function findVaultRow(id: string): HTMLElement | null {
  for (const node of document.querySelectorAll("[data-vault-row]")) {
    if (node instanceof HTMLElement && node.getAttribute("data-vault-row") === id) return node;
  }
  return null;
}

/** Slow ease to the opened block. No-op if it already fits below the sticky header. */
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

/** Wait until a plus-created row is in the DOM, then ease to it. */
export function scrollVaultRowIntoView(id: string) {
  let frames = 0;
  const tick = () => {
    const el = findVaultRow(id);
    if (el) {
      scrollExpandedIntoView(el);
      return;
    }
    if (frames++ < 16) window.requestAnimationFrame(tick);
  };
  window.requestAnimationFrame(tick);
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
