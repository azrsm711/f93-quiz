import { systemRouter } from "./_core/systemRouter";
import { router } from "./_core/trpc";

// The quiz runs entirely in the browser (questions bundled, scores in Supabase or localStorage).
// The server only serves the client and a health check.
export const appRouter = router({
  system: systemRouter,
});

export type AppRouter = typeof appRouter;
