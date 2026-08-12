import { describe, expect, it } from "vitest";
import { mapSupabaseCategory, mapSupabaseQuestion, mapSupabaseScore, preserveLocalOnFailure } from "../client/src/lib/supabase";
import { tickCountdown } from "../shared/quiz";

describe("quiz resilience and Supabase contracts", () => {
  it("moves the timer down one second and expires cleanly at the boundary", () => {
    expect(tickCountdown(3)).toEqual({ remaining: 2, expired: false });
    expect(tickCountdown(1)).toEqual({ remaining: 0, expired: true });
    expect(tickCountdown(0)).toEqual({ remaining: 0, expired: true });
  });

  it("maps database-shaped rows to the quiz domain safely", () => {
    expect(mapSupabaseCategory({ id: "cardio", name: "Cardio", topic: "Care", description: "Desc", icon: "heart", accent: "fuchsia", question_count: 18 })).toMatchObject({ id: "cardio", questionCount: 18 });
    expect(mapSupabaseQuestion({ id: "q-1", category_id: "cardio", difficulty: "Easy", prompt: "Prompt", options: [{ id: "a", label: "A" }], correct_option: "a", explanation: "Why" })).toMatchObject({ categoryId: "cardio", correctOption: "a" });
    expect(mapSupabaseScore({ id: "score-1", player_name: "Player", category_id: "cardio", score: 4, total: 5, duration_seconds: 67, created_at: "2026-08-12T00:00:00.000Z" })).toMatchObject({ playerName: "Player", durationSeconds: 67 });
  });

  it("keeps the local record when a Supabase write is unavailable", async () => {
    const result = await preserveLocalOnFailure(async () => { throw new Error("offline"); }, { id: "local-score" });
    expect(result).toEqual({ value: { id: "local-score" }, persisted: false });
  });
});
