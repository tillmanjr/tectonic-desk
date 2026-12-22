// The git side of the weekly report mirror (scripts/weekly-report-mirror.js): one commit on the
// `feeds` branch holding only the feed, built with plumbing so no worktree or local branch is
// needed, and a branch missing from the remote (it was gone from 2026-11-25) is simply recreated.
import { execFileSync } from "node:child_process";

export const BRANCH = "feeds";
export const FILE = "WeeklyVolcanoRSS.xml";

/** Runs git in `cwd`, returning its trimmed output; throws on a non-zero exit. */
const git = (args, cwd, input) =>
  execFileSync("git", args, {
    cwd,
    input,
    encoding: "utf8",
    stdio: ["pipe", "pipe", "inherit"],
  }).trim();

/**
 * Commits `xml` as the feed on top of the remote's `feeds`, or as a new root commit when the
 * remote has no such branch. Returns null when the remote already holds this document.
 */
export function commitFeed(root, xml, message) {
  let parent = null;
  if (git(["ls-remote", "--heads", "origin", BRANCH], root) !== "") {
    git(
      ["fetch", "--quiet", "origin", `+refs/heads/${BRANCH}:refs/remotes/origin/${BRANCH}`],
      root,
    );
    parent = git(["rev-parse", `origin/${BRANCH}`], root);
  }
  const blob = git(["hash-object", "-w", "--stdin"], root, xml);
  if (parent !== null && git(["rev-parse", `${parent}:${FILE}`], root) === blob) return null;
  const tree = git(["mktree"], root, `100644 blob ${blob}\t${FILE}\n`);
  const commit = git(
    ["commit-tree", tree, ...(parent === null ? [] : ["-p", parent]), "-m", message],
    root,
  );
  return { commit, created: parent === null };
}

/** Moves the remote's `feeds` to `commit`. */
export function pushFeed(root, commit) {
  git(["push", "--quiet", "origin", `${commit}:refs/heads/${BRANCH}`], root);
}
