---
status: current
covers: [apps/server/test/**, apps/web/test/**, apps/server/src/db/**]
---

# Testing notes and pitfalls

- **The full CI runs locally before every push** (`.githooks/pre-push`; activate with `git config core.hooksPath .githooks`). Coverage is 100% in every package.
- **The CI runner is in UTC.** Tests that assume a non-UTC zone fail there and pass locally.
- **Server tests start Postgres through Testcontainers** (`postgres:16-alpine`). CI throws if Docker never answers rather than skipping the suites. `drainPool` in `src/db/client.ts` waits for every client's `remove` event, which avoids FATAL 57P01 errors when the container stops.
- **The prettier fixtures are byte-exact:** the GFZ and Kyoto fixtures under `apps/server/test/fixtures` must never be reformatted. `prettier --write` run inside `apps/server` doesn't read the root `.prettierignore`; pass `--ignore-path ../../.prettierignore`.
- **`apps/web/src/lib/sun.ts` is the subsolar-point helper; Sun frames are `sun-frames.ts`.**
- **Browser automation:** drags need synthetic pointer events. Ask the user to confirm real mouse or touch drags.
- **Acceptance tests** live in `apps/web/test/acceptance/`, one file per feature, each test named with the scenario numbers it covers (custom regions: `custom-regions.test.ts`). They mount the whole app through the router with a fake API, or, for a feature confined to one or two components (the volcano report age, the GVP date, a level's start, range bulletins), those components over `makeContext`; a feature's own store is passed in (`createMyRegions(null)`), and module-level caches (`resetFaultCache`, `resetCoverageCache`) are reset after each test. Custom regions are a Labs feature, off by default, so their tests mount with `labs.customRegions` on (`labsOn()` in the acceptance file, `ctx.settings.set` in component tests); the Labs scenarios pass `createSettings(null)`. The header's one-line check needs a stubbed `ResizeObserver` and `clientWidth` in tests (happy-dom measures every box at 0).
- **A red run must exit non-zero for the redfirst hook.** Run it as `pnpm --filter @tectonic/web test:coverage` (a configured command) without piping it through `grep`: the pipe's exit code hides the failure and the hook keeps blocking the source edit.
- **Suspected Syncthing race:** on 2026-12-11, right after a branch switch, one full run collected only 121 of 125 web test files and failed coverage. Every rerun was green. If the web test-file count drops right after a switch, rerun before investigating.
- **The weekly report mirror's git side** (`scripts/feeds-branch.js`) is tested from the server suite (`test/volcano/feeds-branch.test.ts`) against a throwaway bare origin and clone in the temp directory, with the commit identity set by `vi.stubEnv` for CI machines that have none.
