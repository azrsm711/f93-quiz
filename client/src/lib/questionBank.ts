import { validateCategory, validateQuestionPack, withRealCounts, type QuizCategory, type QuizQuestion } from "@shared/quiz";
import { readJson, removeKey, writeJson } from "./storage";

export const QUESTION_CACHE_KEY = "f93-quiz-question-cache";
export const IMPORTED_PACKS_KEY = "f93-quiz-imported-packs";

export type QuestionCache = { savedAt: number; categories: QuizCategory[]; questions: QuizQuestion[] };
export type ImportedPack = { id: string; name: string; importedAt: number; categories: QuizCategory[]; questions: QuizQuestion[] };

/** Last bank loaded from Supabase, so its (larger) set of questions still works offline later. */
export function loadQuestionCache(): QuestionCache | null {
  const raw = readJson<unknown>(QUESTION_CACHE_KEY, null);
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Record<string, unknown>;
  const pack = validateQuestionPack({ questions: value.questions, categories: value.categories });
  if (!pack.questions.length) return null;
  return { savedAt: typeof value.savedAt === "number" ? value.savedAt : 0, categories: pack.categories, questions: pack.questions };
}

export function saveQuestionCache(categories: QuizCategory[], questions: QuizQuestion[], now = Date.now()) {
  if (!questions.length) return;
  writeJson(QUESTION_CACHE_KEY, { savedAt: now, categories, questions });
}

export function clearQuestionCache() {
  removeKey(QUESTION_CACHE_KEY);
}

export function loadImportedPacks(): ImportedPack[] {
  const raw = readJson<unknown>(IMPORTED_PACKS_KEY, []);
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const value = item as Record<string, unknown>;
    const pack = validateQuestionPack({ questions: value.questions, categories: value.categories });
    if (!pack.questions.length || typeof value.id !== "string") return [];
    return [{ id: value.id, name: typeof value.name === "string" ? value.name.slice(0, 80) : "Pack importé", importedAt: typeof value.importedAt === "number" ? value.importedAt : 0, categories: pack.categories, questions: pack.questions }];
  });
}

export function saveImportedPacks(packs: ImportedPack[]) {
  writeJson(IMPORTED_PACKS_KEY, packs);
}

/** Category for an imported question whose category is not in the bank yet. */
export function fallbackCategory(id: string): QuizCategory {
  return validateCategory({ id, name: id.length <= 24 ? id : `${id.slice(0, 23)}…`, topic: "Questions importées", description: "Catégorie ajoutée par un pack importé.", icon: "stethoscope", accent: "cyan" })!;
}

/**
 * Base bank (Supabase or built-in) + imported packs. A question id already in the bank is kept from the bank.
 * Categories get their real question counts.
 */
export function mergeBank(baseCategories: QuizCategory[], baseQuestions: QuizQuestion[], packs: ImportedPack[]) {
  const questions = [...baseQuestions];
  const ids = new Set(questions.map((question) => question.id));
  const categories = [...baseCategories];
  for (const pack of packs) {
    for (const category of pack.categories) if (!categories.some((item) => item.id === category.id)) categories.push(category);
    for (const question of pack.questions) {
      if (ids.has(question.id)) continue;
      ids.add(question.id);
      questions.push(question);
      if (!categories.some((item) => item.id === question.categoryId)) categories.push(fallbackCategory(question.categoryId));
    }
  }
  return { categories: withRealCounts(categories, questions), questions };
}
