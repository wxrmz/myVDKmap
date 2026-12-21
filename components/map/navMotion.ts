"use client";

type Push = (href: string) => void;

export const NAV_VT = "data-nav-vt";
const CARD = 'section:is([aria-label="Панель"], [aria-label="Раздел"])';
export const isPhone = () => matchMedia("(max-width: 767.98px)").matches;
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

let showPage: (() => void) | null = null;
let closing: { slide: true } | { height: number } | null = null;

export function crossFadeTo(href: string, push: Push) {
  if (!document.startViewTransition || still()) return push(href);
  const root = document.documentElement;
  root.setAttribute(NAV_VT, "");
  const t = document.startViewTransition(
    () =>
      new Promise<void>((resolve) => {
        showPage = resolve;
        setTimeout(resolve, 600);
        push(href);
      }),
  );
  t.finished.finally(() => root.removeAttribute(NAV_VT));
}

export function closeTo(href: string, push: Push) {
  const card = document.querySelector<HTMLElement>(CARD);
  if (!card || still()) return push(href);
  const flow = card.getAttribute("aria-label") === "Раздел";
  if (flow && !isPhone()) return crossFadeTo(href, push);
  let gone = false;
  const after = () => {
    if (gone) return;
    gone = true;
    push(href);
  };
  setTimeout(after, 400);
  if (flow) {
    closing = { slide: true };
    card
      .animate({ transform: ["none", "translateY(100%)"] }, { duration: 240, easing: "cubic-bezier(0.4, 0, 1, 1)", fill: "forwards" })
      .finished.then(after, after);
    return;
  }
  const page = card.querySelector<HTMLElement>("[data-page]");
  if (!page) return after();
  closing = { height: card.offsetHeight };
  page.animate({ opacity: [1, 0] }, { duration: 150, easing: "ease-in", fill: "forwards" }).finished.then(after, after);
}

export function pageArrived(page: HTMLElement | null) {
  showPage?.();
  showPage = null;
  const c = closing;
  closing = null;
  page?.getAnimations().forEach((a) => a.cancel());
  const card = document.querySelector<HTMLElement>(CARD);
  if (!c || !card) return false;
  if ("slide" in c) {
    card.animate({ transform: ["translateY(100%)", "none"] }, { duration: 280, easing: "cubic-bezier(0.2, 0, 0, 1)" });
    return true;
  }
  if (!isPhone() && card.offsetHeight !== c.height)
    card.animate({ height: [`${c.height}px`, `${card.offsetHeight}px`] }, { duration: 260, easing: "cubic-bezier(0.2, 0, 0, 1)" });
  return false;
}
