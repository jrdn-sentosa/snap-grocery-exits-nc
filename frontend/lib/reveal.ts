/**
 * A ref for page sections: a section that starts below the screen fades and rises once when it first scrolls into view (the motion is
 * in globals.css). A section already on screen is left alone, nothing replays on the way back, and with reduced motion nothing is
 * hidden at all. A data attribute, not a class, so React's re-renders do not undo it.
 */
export function reveal(el: HTMLElement | null) {
  if (!el || el.dataset.reveal || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (el.getBoundingClientRect().top < window.innerHeight) return;
  el.dataset.reveal = "wait";
  const watcher = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    el.dataset.reveal = "in";
    watcher.disconnect();
  });
  watcher.observe(el);
  return () => {
    watcher.disconnect();
    delete el.dataset.reveal; // React runs refs twice in development; start again cleanly
  };
}
