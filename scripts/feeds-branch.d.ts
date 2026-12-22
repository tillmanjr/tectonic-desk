// Types for scripts/feeds-branch.js, so the server's tests can import it.
export declare const BRANCH: string;
export declare const FILE: string;
export declare function commitFeed(
  root: string,
  xml: string,
  message: string,
): { commit: string; created: boolean } | null;
export declare function pushFeed(root: string, commit: string): void;
