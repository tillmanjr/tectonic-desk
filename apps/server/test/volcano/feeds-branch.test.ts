// The weekly report mirror's git side (scripts/feeds-branch.js; the volcano backlog of 2026-12-21, now in git history,
// item 2): it must recreate `feeds` when the branch is missing, and leave it alone when nothing changed.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { commitFeed, pushFeed } from "../../../../scripts/feeds-branch.js";

/** A commit identity for CI machines that have none. */
const IDENTITY = {
  GIT_AUTHOR_NAME: "test",
  GIT_AUTHOR_EMAIL: "test@example.org",
  GIT_COMMITTER_NAME: "test",
  GIT_COMMITTER_EMAIL: "test@example.org",
};
const git = (args: string[], cwd: string): string =>
  execFileSync("git", args, { cwd, encoding: "utf8" }).trim();

let base: string;
let origin: string;
let work: string;

beforeEach(() => {
  for (const [k, v] of Object.entries(IDENTITY)) vi.stubEnv(k, v);
  base = mkdtempSync(join(tmpdir(), "feeds-branch-"));
  origin = join(base, "origin.git");
  work = join(base, "work");
  git(["init", "--quiet", "--bare", origin], base);
  mkdirSync(work);
  git(["init", "--quiet", "-b", "main"], work);
  git(["commit", "--quiet", "--allow-empty", "-m", "app"], work);
  git(["remote", "add", "origin", origin], work);
  git(["push", "--quiet", "origin", "main"], work);
});
afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(base, { recursive: true, force: true });
});

const remoteFeeds = () => git(["ls-remote", "--heads", origin, "feeds"], work);

describe("the feeds branch", () => {
  it("is recreated holding only the feed when it is missing on the remote", () => {
    expect(remoteFeeds()).toBe("");
    const result = commitFeed(work, "<rss>one</rss>", "Weekly report feed as of 2026-12-17");
    expect(result).toMatchObject({ created: true });
    pushFeed(work, result?.commit ?? "");
    expect(remoteFeeds()).toContain("refs/heads/feeds");
    expect(git(["ls-tree", "--name-only", "-r", "feeds"], origin)).toBe("WeeklyVolcanoRSS.xml");
    expect(git(["show", "feeds:WeeklyVolcanoRSS.xml"], origin)).toBe("<rss>one</rss>");
    expect(git(["rev-list", "--count", "feeds"], origin)).toBe("1");
  });
  it("makes no commit when the feed is unchanged", () => {
    pushFeed(work, commitFeed(work, "<rss>one</rss>", "first")?.commit ?? "");
    expect(commitFeed(work, "<rss>one</rss>", "again")).toBeNull();
  });
  it("adds a commit on top when the feed changed", () => {
    pushFeed(work, commitFeed(work, "<rss>one</rss>", "first")?.commit ?? "");
    const next = commitFeed(work, "<rss>two</rss>", "second");
    expect(next).toMatchObject({ created: false });
    pushFeed(work, next?.commit ?? "");
    expect(git(["show", "feeds:WeeklyVolcanoRSS.xml"], origin)).toBe("<rss>two</rss>");
    expect(git(["rev-list", "--count", "feeds"], origin)).toBe("2");
    expect(git(["log", "-1", "--format=%s", "feeds"], origin)).toBe("second");
  });
  it("leaves the app's own branches alone", () => {
    pushFeed(work, commitFeed(work, "<rss>one</rss>", "first")?.commit ?? "");
    expect(git(["rev-list", "--count", "main"], origin)).toBe("1");
    expect(git(["branch", "--list", "feeds"], work)).toBe("");
  });
});
