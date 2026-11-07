import { gsap } from 'gsap';

/**
 * Shared motion helpers. Per DESIGN.md conventions:
 * motion exists to acknowledge actions and explain state — never decoration.
 * Every helper collapses silently under `prefers-reduced-motion`.
 */
export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Fade + slide-in reveal for a panel that just appeared (state-change feedback). */
export function revealPanel(el: HTMLElement | null, opts?: { y?: number; duration?: number }): void {
  if (!el || prefersReducedMotion()) return;
  gsap.fromTo(
    el,
    { autoAlpha: 0, y: opts?.y ?? 10 },
    {
      autoAlpha: 1,
      y: 0,
      duration: opts?.duration ?? 0.32,
      ease: 'power2.out',
      clearProps: 'transform,opacity,visibility',
      overwrite: 'auto',
    },
  );
}

/** Small pop feedback on a scoped element; silently skips missing nodes. */
export function bump(
  el: HTMLElement | SVGElement | null,
  prop: 'scale',
  to: number,
  duration: number,
): void {
  if (!el || prefersReducedMotion()) return;
  gsap.fromTo(
    el,
    { [prop]: 1 },
    { [prop]: to, duration, yoyo: true, repeat: 1, ease: 'power1.inOut', overwrite: 'auto', transformOrigin: '50% 50%' },
  );
}
