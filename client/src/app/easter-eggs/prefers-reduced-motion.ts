/** Whether the user turned animations off on their computer. Easter eggs that move stay hidden for them. */
export function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
