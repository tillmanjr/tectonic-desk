/** True when the parts, side by side with `gap` between them, fit in `available` pixels. */
export function fitsOneLine(available: number, widths: readonly number[], gap: number): boolean {
  const total = widths.reduce((a, w) => a + w, 0) + gap * Math.max(0, widths.length - 1);
  return total <= available;
}

const px = (v: string): number => Number.parseFloat(v) || 0;

/**
 * Watches whether the header's flowing parts (title, page picker, region tabs) fit on one line,
 * room being the header's width less its right padding (the pinned Help and Settings), and calls
 * `set` now and on every resize. Returns a stop function.
 */
export function watchOneLine(
  header: HTMLElement,
  parts: () => readonly HTMLElement[],
  set: (oneLine: boolean) => void,
): () => void {
  function measure(): void {
    const style = getComputedStyle(header);
    const room = header.clientWidth - px(style.paddingRight);
    const widths = parts().map((p) => p.getBoundingClientRect().width);
    set(fitsOneLine(room, widths, px(style.columnGap)));
  }
  const observer = new ResizeObserver(measure);
  observer.observe(header);
  for (const p of parts()) observer.observe(p);
  measure();
  return () => {
    observer.disconnect();
  };
}
