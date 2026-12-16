export type RouteView = "setup" | "study" | "leaderboard" | "history";

export const ROUTES: Record<RouteView, string> = {
  setup: "/jouer",
  study: "/reviser",
  leaderboard: "/classement",
  history: "/historique",
};

/** Maps an address to a view. « / » is the home page (same as /jouer). Unknown paths return null. */
export function viewForPath(path: string): RouteView | null {
  const clean = path.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  if (clean === "/" || clean === ROUTES.setup) return "setup";
  if (clean === ROUTES.study) return "study";
  if (clean === ROUTES.leaderboard) return "leaderboard";
  if (clean === ROUTES.history) return "history";
  return null;
}
