import { describe, expect, it } from "vitest";
import { buildSession, countQuestionsByCategory, dailyChallenge, examSession, fiftyFifty, hashString, letterFor, localDateKey, scoreAnswers, breakdownByCategory, seededShuffle, sessionFromIds, shuffleQuestionOptions, validateQuestionPack, withRealCounts } from "./quiz";
import { deterministicSessionQuestions, formatDuration, gradeForScore, isHighScore, percentageFor, type QuizQuestion } from "./quiz";

const questions: QuizQuestion[] = [
  { id: "1", categoryId: "cardio", difficulty: "Easy", prompt: "Q1", options: [], correctOption: "a", explanation: "" },
  { id: "2", categoryId: "cardio", difficulty: "Medium", prompt: "Q2", options: [], correctOption: "a", explanation: "" },
  { id: "3", categoryId: "clinical", difficulty: "Easy", prompt: "Q3", options: [], correctOption: "a", explanation: "" },
];

describe("quiz scoring utilities", () => {
  it("calculates a rounded percentage without dividing by zero", () => {
    expect(percentageFor(3, 4)).toBe(75);
    expect(percentageFor(1, 0)).toBe(0);
  });

  it("assigns predictable grade bands and high-score eligibility", () => {
    expect(gradeForScore(5, 5).label).toBe("Maîtrise");
    expect(gradeForScore(4, 5).label).toBe("Distinction");
    expect(isHighScore(4, 5)).toBe(true);
    expect(isHighScore(3, 5)).toBe(false);
  });

  it("formats elapsed time for the results and score history views", () => {
    expect(formatDuration(65)).toBe("01:05");
    expect(formatDuration(-1)).toBe("00:00");
  });

  it("prioritizes matching category and difficulty questions without duplicates", () => {
    const result = deterministicSessionQuestions(questions, "cardio", "Easy", 3);
    expect(result.map((question) => question.id)).toEqual(["1", "2", "3"]);
  });
});

const bank: QuizQuestion[] = Array.from({ length: 12 }, (_, index) => ({
  id: `q${index + 1}`,
  categoryId: index < 6 ? "cardio" : index < 9 ? "neuro" : "safety",
  difficulty: (["Easy", "Medium", "Hard"] as const)[index % 3],
  prompt: `Question ${index + 1}`,
  options: [{ id: "a", label: "A" }, { id: "b", label: "B" }, { id: "c", label: "C" }, { id: "d", label: "D" }],
  correctOption: "b",
  explanation: "Parce que.",
}));

describe("seeded shuffles", () => {
  it("gives the same order for the same seed and keeps every item", () => {
    const first = seededShuffle(bank, 42).map((question) => question.id);
    expect(seededShuffle(bank, 42).map((question) => question.id)).toEqual(first);
    expect([...first].sort()).toEqual(bank.map((question) => question.id).sort());
    expect(seededShuffle(bank, 43).map((question) => question.id)).not.toEqual(first);
  });

  it("shuffles answers without changing option ids or the right answer", () => {
    const shuffled = shuffleQuestionOptions(bank[0], 7);
    expect(shuffled.correctOption).toBe("b");
    expect(shuffled.options.map((option) => option.id).sort()).toEqual(["a", "b", "c", "d"]);
    expect(shuffleQuestionOptions(bank[0], 7).options).toEqual(shuffled.options);
    expect(letterFor(0)).toBe("A");
    expect(letterFor(3)).toBe("D");
  });

  it("hashes strings to stable unsigned numbers", () => {
    expect(hashString("2026-12-16")).toBe(hashString("2026-12-16"));
    expect(hashString("a")).not.toBe(hashString("b"));
    expect(hashString("x")).toBeGreaterThanOrEqual(0);
  });
});

describe("real question counts", () => {
  it("counts questions per category and difficulty from the bank", () => {
    const counts = countQuestionsByCategory(bank);
    expect(counts.cardio.total).toBe(6);
    expect(counts.neuro.total).toBe(3);
    expect(counts.cardio.byDifficulty).toEqual({ Easy: 2, Medium: 2, Hard: 2 });
  });

  it("replaces typed counts with the real ones (0 for an empty category)", () => {
    const categories = withRealCounts([
      { id: "cardio", name: "Cardio", topic: "", description: "", icon: "heart", accent: "fuchsia", questionCount: 18 },
      { id: "empty", name: "Vide", topic: "", description: "", icon: "brain", accent: "violet", questionCount: 12 },
    ], bank);
    expect(categories.map((category) => category.questionCount)).toEqual([6, 0]);
  });
});

describe("session builder", () => {
  const base = { difficulty: "Easy" as const, shuffleQuestions: false, shuffleAnswers: false, seed: 1 };

  it("keeps a category series inside its category, matching difficulty first", () => {
    const result = buildSession(bank, { ...base, categoryId: "neuro", count: 5 });
    expect(result.every((question) => question.categoryId === "neuro")).toBe(true);
    expect(result).toHaveLength(3);
    expect(result[0].difficulty).toBe("Easy");
  });

  it("supports 5, 10 and all questions", () => {
    expect(buildSession(bank, { ...base, categoryId: "all", count: 5 })).toHaveLength(5);
    expect(buildSession(bank, { ...base, categoryId: "all", count: 10 })).toHaveLength(10);
    expect(buildSession(bank, { ...base, categoryId: "all", count: "all" })).toHaveLength(12);
  });

  it("mixes every category in « Toutes les catégories »", () => {
    const result = buildSession(bank, { ...base, categoryId: "all", count: "all", shuffleQuestions: true, seed: 9 });
    expect(new Set(result.map((question) => question.categoryId))).toEqual(new Set(["cardio", "neuro", "safety"]));
  });

  it("is reproducible with a seed (so the review matches what was played)", () => {
    const options = { ...base, categoryId: "all", count: 6 as const, shuffleQuestions: true, shuffleAnswers: true, seed: 123 };
    expect(buildSession(bank, options)).toEqual(buildSession(bank, options));
  });

  it("builds series from id lists and ignores unknown ids", () => {
    const result = sessionFromIds(bank, ["q3", "missing", "q1", "q3"], { seed: 1, shuffleQuestions: false, shuffleAnswers: false });
    expect(result.map((question) => question.id)).toEqual(["q3", "q1"]);
    expect(sessionFromIds(bank, ["q1", "q2", "q3"], { seed: 1, shuffleQuestions: false, shuffleAnswers: false, limit: 2 })).toHaveLength(2);
  });
});

describe("daily challenge and exam", () => {
  it("gives the same questions to everyone on the same date, and changes with the date", () => {
    const today = dailyChallenge(bank, "2026-12-16").map((question) => question.id);
    expect(dailyChallenge([...bank].reverse(), "2026-12-16").map((question) => question.id)).toEqual(today);
    expect(today).toHaveLength(5);
    expect(dailyChallenge(bank, "2026-12-17").map((question) => question.id)).not.toEqual(today);
  });

  it("formats the local date key", () => {
    expect(localDateKey(new Date(2026, 0, 5))).toBe("2026-01-05");
  });

  it("limits the exam to the bank size and gives 60 s per question in total", () => {
    const exam = examSession(bank, 5);
    expect(exam.questions).toHaveLength(12);
    expect(exam.totalSeconds).toBe(12 * 60);
    expect(examSession(bank, 5, 4).questions).toHaveLength(4);
  });
});

describe("hints and scoring", () => {
  it("50/50 hides two wrong answers and never the right one", () => {
    const hidden = fiftyFifty(bank[0], 3);
    expect(hidden).toHaveLength(2);
    expect(hidden).not.toContain("b");
    expect(fiftyFifty({ ...bank[0], options: bank[0].options.slice(0, 3) }, 3)).toHaveLength(1);
    expect(fiftyFifty({ ...bank[0], options: bank[0].options.slice(0, 2) }, 3)).toHaveLength(0);
  });

  it("scores answers and breaks results down by category", () => {
    const questions = [bank[0], bank[6], bank[7]];
    const answers = [{ questionId: "q1", selected: "b" }, { questionId: "q7", selected: "a" }, { questionId: "q8", selected: "b" }];
    expect(scoreAnswers(questions, answers)).toBe(2);
    expect(breakdownByCategory(questions, answers)).toEqual({ cardio: { correct: 1, total: 1 }, neuro: { correct: 1, total: 2 } });
  });
});

describe("question pack validation", () => {
  it("accepts valid questions and reports invalid ones", () => {
    const result = validateQuestionPack({
      questions: [
        bank[0],
        { ...bank[1], correctOption: "z" },
        { ...bank[2], difficulty: "Facile" },
        { ...bank[3], options: [{ id: "a", label: "Seule" }] },
        bank[0],
        "pas une question",
      ],
      categories: [{ id: "pharma", name: "Pharmacologie", icon: "inconnu" }],
    });
    expect(result.questions.map((question) => question.id)).toEqual(["q1"]);
    expect(result.errors).toHaveLength(5);
    expect(result.categories[0]).toMatchObject({ id: "pharma", icon: "stethoscope" });
  });

  it("accepts a bare array and refuses other shapes", () => {
    expect(validateQuestionPack([bank[0]]).questions).toHaveLength(1);
    expect(validateQuestionPack({ nope: true }).errors[0]).toMatch(/questions/);
    expect(validateQuestionPack(null).questions).toHaveLength(0);
  });
});

describe("optional course fields", () => {
  it("keeps a source reference and category intro lines when present", () => {
    const result = validateQuestionPack({ questions: [{ ...bank[0], source: "  Chapitre 3, p. 42 " }], categories: [{ id: "c", name: "C", intro: ["Point clé", 4, ""] }] });
    expect(result.questions[0].source).toBe("Chapitre 3, p. 42");
    expect(result.categories[0].intro).toEqual(["Point clé"]);
    expect(validateQuestionPack({ questions: [bank[0]] }).questions[0].source).toBeUndefined();
  });
});
