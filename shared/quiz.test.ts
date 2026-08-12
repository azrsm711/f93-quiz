import { describe, expect, it } from "vitest";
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
