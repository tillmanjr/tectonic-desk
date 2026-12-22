// H6/H7 alignment (docs/superpowers/specs/2026-12-22-compact-header-design.md): happy-dom lays
// nothing out, so this checks the arithmetic in the stylesheet. Help and Settings are pinned at a
// fixed top; the pills on the title's line are centred on the title, so the title must be at least
// that top, a pill and that top again, or the pills sit higher than the pinned pair.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(import.meta.dirname, "../../src/styles.css"), "utf8");

/** The px value of `prop` in the first rule whose selector list is exactly `selector`. */
function px(selector: string, prop: string): number {
  const at = css.indexOf(`\n${selector} {`);
  expect(at, selector).toBeGreaterThanOrEqual(0);
  const body = css.slice(at, css.indexOf("}", at));
  const m = new RegExp(`\\n\\s*${prop}:\\s*([\\d.]+)px;`).exec(body);
  expect(m, `${selector} ${prop}`).not.toBeNull();
  return Number(m?.[1]);
}

describe("header alignment", () => {
  it("the title is tall enough that the pills on its line centre where Help and Settings are pinned", () => {
    expect(px(".help", "top")).toBe(px(".settings", "top"));
    expect(px(".pages", "height")).toBe(px(".tabs", "height"));
    expect(px("h1", "min-height")).toBe(2 * px(".help", "top") + px(".pages", "height"));
  });
});
