import type { QuizQuestion } from "@shared/quiz";

/** Plain-text error report the learner can paste into an email or message. Nothing is sent automatically. */
export function buildErrorReport(question: QuizQuestion, note: string, extras: { categoryName?: string; when?: Date } = {}) {
  const right = question.options.find((option) => option.id === question.correctOption);
  const lines = [
    "F93 Quiz — signalement d’une question",
    `Question : ${question.id}${extras.categoryName ? ` (${extras.categoryName}, ${question.difficulty})` : ` (${question.difficulty})`}`,
    `Énoncé : ${question.prompt}`,
    ...question.options.map((option) => `  - ${option.label}${option.id === question.correctOption ? "  ← réponse indiquée" : ""}`),
    `Réponse indiquée : ${right?.label ?? question.correctOption}`,
    `Explication : ${question.explanation}`,
    `Remarque : ${note.trim() || "(aucune remarque)"}`,
    `Date : ${(extras.when ?? new Date()).toLocaleString("fr-CA")}`,
  ];
  return lines.join("\n");
}

export async function copyText(text: string) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the textarea fallback
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  } catch {
    return false;
  }
}
