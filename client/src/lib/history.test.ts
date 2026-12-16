import { describe, expect, it } from "vitest";
import type { ScoreRecord } from "@shared/quiz";
import { accuracyByCategory, accuracyByDifficulty, averageSecondsPerQuestion, bestFor, buildExport, filterRecords, historyToCsv, isPersonalBest, mergeHistory, NO_CATEGORY_FILTER, parseImport, personalBests, rankRecords, sanitizeHistory, WEEK_MS } from "./history";

const record = (overrides: Partial<ScoreRecord>): ScoreRecord => ({ id: "r", playerName: "Ana", categoryId: "cardio", score: 3, total: 5, durationSeconds: 60, createdAt: 1000, ...overrides });

describe("stored history", () => {
  it("keeps old records (no difficulty) and drops broken ones", () => {
    const stored = [record({ id: "old" }), { id: "bad", score: 9, total: 5 }, null, record({ id: "new", difficulty: "Hard", mode: "mixed", breakdown: { cardio: { correct: 1, total: 2 }, x: { correct: 9, total: 1 } } })];
    const result = sanitizeHistory(stored);
    expect(result.map((item) => item.id)).toEqual(["old", "new"]);
    expect(result[0].difficulty).toBeUndefined();
    expect(result[1].breakdown).toEqual({ cardio: { correct: 1, total: 2 } });
    expect(sanitizeHistory("nope")).toEqual([]);
  });

  it("merges imports without duplicates, newest first", () => {
    const merged = mergeHistory([record({ id: "a", createdAt: 1 })], [record({ id: "a", createdAt: 1 }), record({ id: "b", createdAt: 5 })]);
    expect(merged.added).toBe(1);
    expect(merged.records.map((item) => item.id)).toEqual(["b", "a"]);
  });
});

describe("rankings and filters", () => {
  const now = 10 * WEEK_MS;
  const rows = [
    record({ id: "1", score: 5, durationSeconds: 90, difficulty: "Easy", createdAt: now - 1000 }),
    record({ id: "2", score: 5, durationSeconds: 40, difficulty: "Hard", createdAt: now - 2 * WEEK_MS }),
    record({ id: "3", score: 2, categoryId: "neuro", createdAt: now - 1000 }),
  ];

  it("ranks by accuracy then speed", () => {
    expect(rankRecords(rows).map((item) => item.id)).toEqual(["2", "1", "3"]);
  });

  it("filters by category, difficulty and week", () => {
    expect(filterRecords(rows, { categoryId: "neuro", difficulty: "all", period: "all" }, now).map((item) => item.id)).toEqual(["3"]);
    expect(filterRecords(rows, { categoryId: NO_CATEGORY_FILTER, difficulty: "Hard", period: "all" }, now).map((item) => item.id)).toEqual(["2"]);
    expect(filterRecords(rows, { categoryId: NO_CATEGORY_FILTER, difficulty: "all", period: "week" }, now).map((item) => item.id)).toEqual(["1", "3"]);
  });
});

describe("statistics", () => {
  it("computes accuracy per category (using mixed-series breakdowns) and per difficulty", () => {
    const rows = [record({ score: 4, total: 5, difficulty: "Easy" }), record({ id: "m", categoryId: "all", score: 2, total: 3, breakdown: { cardio: { correct: 1, total: 1 }, neuro: { correct: 1, total: 2 } } })];
    expect(accuracyByCategory(rows)).toEqual([{ key: "cardio", correct: 5, total: 6, percent: 83 }, { key: "neuro", correct: 1, total: 2, percent: 50 }]);
    expect(accuracyByDifficulty(rows).map((row) => row.key)).toEqual(["Easy", "unknown"]);
    expect(averageSecondsPerQuestion([record({ durationSeconds: 50, total: 5 }), record({ durationSeconds: 30, total: 5 })])).toBe(8);
  });

  it("finds personal bests per category and difficulty", () => {
    const first = record({ id: "a", score: 3, difficulty: "Easy", createdAt: 1 });
    const second = record({ id: "b", score: 4, difficulty: "Easy", createdAt: 2 });
    const third = record({ id: "c", score: 2, difficulty: "Easy", createdAt: 3 });
    const all = [first, second, third];
    expect(isPersonalBest(all, second)).toBe(true);
    expect(isPersonalBest(all, third)).toBe(false);
    expect(bestFor(all, "cardio", "Easy", "b")?.id).toBe("a");
    expect(personalBests([...all, record({ id: "h", difficulty: "Hard", score: 1 })]).map((item) => item.id).sort()).toEqual(["b", "h"]);
  });
});

describe("export and import", () => {
  it("round-trips our own export file", () => {
    const bundle = buildExport([record({ id: "x" })], { bookmarks: ["q1"] }, new Date("2026-12-16T10:00:00Z"));
    const parsed = parseImport(JSON.stringify(bundle));
    expect(parsed.error).toBeUndefined();
    expect(parsed.history.map((item) => item.id)).toEqual(["x"]);
    expect(parsed.study).toEqual({ bookmarks: ["q1"] });
  });

  it("refuses invalid or foreign files", () => {
    expect(parseImport("{oops").error).toBeTruthy();
    expect(parseImport(JSON.stringify({ app: "autre", history: [] })).error).toBeTruthy();
    expect(parseImport(JSON.stringify([record({ id: "bare" })])).history).toHaveLength(1);
  });

  it("writes CSV with quoted cells and neutralised formulas", () => {
    const csv = historyToCsv([record({ playerName: "=HYPERLINK(\"x\")", difficulty: "Easy" })], () => "Cardio, rythme");
    const [header, row] = csv.split("\n");
    expect(header).toBe("date,joueur,categorie,niveau,mode,score,total,precision_pct,duree_s");
    expect(row).toContain("\"'=HYPERLINK(\"\"x\"\")\"");
    expect(row).toContain("\"Cardio, rythme\"");
  });
});
