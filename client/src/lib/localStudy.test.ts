import { describe, expect, it } from "vitest";
import { addActivity, applyAnswer, boxCounts, currentStreak, dueCards, leitnerReview, longestStreak, mergeStudy, mistakeIds, recordMistakeResult, sanitizeStudy, todayCount, addConfidence, EMPTY_CONFIDENCE, LEITNER_INTERVAL_DAYS } from "./localStudy";

const DAY = 24 * 60 * 60 * 1000;

describe("mistake bank", () => {
  it("adds misses and clears a question after two right answers in a row", () => {
    let bank = recordMistakeResult({}, "q1", false, 1);
    bank = recordMistakeResult(bank, "q1", false, 2);
    expect(bank.q1).toEqual({ misses: 2, lastMissedAt: 2, correctStreak: 0 });
    bank = recordMistakeResult(bank, "q1", true);
    expect(bank.q1.correctStreak).toBe(1);
    bank = recordMistakeResult(bank, "q1", false, 3);
    expect(bank.q1.correctStreak).toBe(0);
    bank = recordMistakeResult(recordMistakeResult(bank, "q1", true), "q1", true);
    expect(bank.q1).toBeUndefined();
  });

  it("ignores right answers for questions never missed and sorts by misses", () => {
    expect(recordMistakeResult({}, "q9", true)).toEqual({});
    const bank = { a: { misses: 1, lastMissedAt: 5, correctStreak: 0 }, b: { misses: 3, lastMissedAt: 1, correctStreak: 0 }, c: { misses: 1, lastMissedAt: 9, correctStreak: 0 } };
    expect(mistakeIds(bank)).toEqual(["b", "c", "a"]);
  });
});

describe("Leitner boxes", () => {
  it("starts missed questions in box 1, due now", () => {
    const deck = leitnerReview({}, "q1", false, 1000);
    expect(deck.q1).toEqual({ box: 1, dueAt: 1000, lastSeenAt: 1000 });
    expect(dueCards(deck, 1000)).toEqual(["q1"]);
  });

  it("moves a right answer up one box with a longer wait, and retires it after the last box", () => {
    let deck = leitnerReview({}, "q1", false, 0);
    deck = leitnerReview(deck, "q1", true, 0);
    expect(deck.q1.box).toBe(2);
    expect(deck.q1.dueAt).toBe(LEITNER_INTERVAL_DAYS[1] * DAY);
    expect(dueCards(deck, 0)).toEqual([]);
    for (let step = 0; step < 3; step += 1) deck = leitnerReview(deck, "q1", true, 0);
    expect(deck.q1.box).toBe(5);
    expect(boxCounts(deck)).toEqual([0, 0, 0, 0, 1]);
    deck = leitnerReview(deck, "q1", true, 0);
    expect(deck.q1).toBeUndefined();
  });

  it("sends a card back to box 1 on a mistake", () => {
    let deck = leitnerReview(leitnerReview({}, "q1", false, 0), "q1", true, 0);
    deck = leitnerReview(deck, "q1", false, 50);
    expect(deck.q1).toEqual({ box: 1, dueAt: 50, lastSeenAt: 50 });
  });
});

describe("daily streak and goal", () => {
  const day = (offset: number) => new Date(2026, 11, 16 + offset, 12);

  it("counts consecutive days ending today or yesterday", () => {
    let log = addActivity({}, 3, day(-2));
    log = addActivity(log, 2, day(-1));
    expect(currentStreak(log, day(0))).toBe(2);
    log = addActivity(log, 1, day(0));
    expect(currentStreak(log, day(0))).toBe(3);
    expect(currentStreak(log, day(2))).toBe(0);
    expect(todayCount(log, day(0))).toBe(1);
  });

  it("finds the longest run across months", () => {
    const log = { "2026-11-29": 1, "2026-11-30": 2, "2026-12-01": 1, "2026-12-05": 1 };
    expect(longestStreak(log)).toBe(3);
    expect(addActivity({}, 0)).toEqual({});
  });
});

describe("study state", () => {
  it("applies one answer to every local tool", () => {
    let state = sanitizeStudy({});
    state = applyAnswer(state, { questionId: "q1", correct: false, confidence: "sure" }, 1000);
    expect(state.mistakes.q1.misses).toBe(1);
    expect(state.leitner.q1.box).toBe(1);
    expect(state.confidence.sure).toEqual({ correct: 0, total: 1 });
    expect(Object.values(state.activity)).toEqual([1]);
  });

  it("does not move a card up when it is answered before it is due outside a review series", () => {
    let state = applyAnswer(sanitizeStudy({}), { questionId: "q1", correct: false }, 0);
    state = applyAnswer(state, { questionId: "q1", correct: true }, 0);
    expect(state.leitner.q1.box).toBe(2);
    state = applyAnswer(state, { questionId: "q1", correct: true }, 10);
    expect(state.leitner.q1.box).toBe(2);
    state = applyAnswer(state, { questionId: "q1", correct: true, fromLeitner: true }, 10);
    expect(state.leitner.q1.box).toBe(3);
  });

  it("drops broken stored data instead of crashing", () => {
    const state = sanitizeStudy({ mistakes: { q1: { misses: "x" }, q2: { misses: 2 } }, bookmarks: ["q1", 5, "q1"], leitner: { q3: { box: 99, dueAt: 1 } }, activity: { nope: 3, "2026-12-16": 2 }, confidence: { sure: { correct: 5, total: 2 } } });
    expect(Object.keys(state.mistakes)).toEqual(["q2"]);
    expect(state.bookmarks).toEqual(["q1"]);
    expect(state.leitner.q3.box).toBe(5);
    expect(state.activity).toEqual({ "2026-12-16": 2 });
    expect(state.confidence.sure).toEqual({ correct: 0, total: 0 });
    expect(sanitizeStudy("garbage").bookmarks).toEqual([]);
  });

  it("merges imported study data without losing local progress", () => {
    const local = sanitizeStudy({ bookmarks: ["a"], activity: { "2026-12-15": 4 }, mistakes: { q1: { misses: 1, lastMissedAt: 1, correctStreak: 0 } } });
    const incoming = sanitizeStudy({ bookmarks: ["b", "a"], activity: { "2026-12-15": 2, "2026-12-14": 3 }, mistakes: { q1: { misses: 3, lastMissedAt: 2, correctStreak: 0 } } });
    const merged = mergeStudy(local, incoming);
    expect(merged.bookmarks).toEqual(["a", "b"]);
    expect(merged.activity).toEqual({ "2026-12-15": 4, "2026-12-14": 3 });
    expect(merged.mistakes.q1.misses).toBe(3);
  });

  it("tracks confidence calibration", () => {
    const log = addConfidence(addConfidence(EMPTY_CONFIDENCE, "guess", true), "guess", false);
    expect(log.guess).toEqual({ correct: 1, total: 2 });
    expect(EMPTY_CONFIDENCE.guess.total).toBe(0);
  });
});
