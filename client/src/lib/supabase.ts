import type { SupabaseClient } from "@supabase/supabase-js";
import type { Difficulty, QuizCategory, QuizQuestion, ScoreRecord } from "@shared/quiz";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const isSupabaseReady = Boolean(url && key);

// The Supabase library is loaded on demand so the quiz itself starts faster (and works without it).
let clientPromise: Promise<SupabaseClient | null> | null = null;
export function getSupabase() {
  if (!isSupabaseReady) return Promise.resolve(null);
  clientPromise ??= import("@supabase/supabase-js")
    .then(({ createClient }) => createClient(url!, key!, { auth: { persistSession: false } }))
    .catch(() => {
      clientPromise = null;
      return null;
    });
  return clientPromise;
}

/** Rejects when a request hangs (an unreachable project can stall for a long time). */
export function withTimeout<T>(promise: PromiseLike<T>, ms = 8000) {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms);
    Promise.resolve(promise).then((value) => { clearTimeout(timer); resolve(value); }, (error) => { clearTimeout(timer); reject(error); });
  });
}

type CategoryRow = {
  id: string; name: string; topic: string; description: string; icon: QuizCategory["icon"]; accent: QuizCategory["accent"]; question_count: number;
};
type QuestionRow = {
  id: string; category_id: string; difficulty: Difficulty; prompt: string; options: QuizQuestion["options"]; correct_option: string; explanation: string;
};
type ScoreRow = {
  id: string; player_name: string; category_id: string; score: number; total: number; duration_seconds: number; created_at: string; difficulty?: Difficulty | null;
};

export const mapSupabaseCategory = (row: CategoryRow): QuizCategory => ({ id: row.id, name: row.name, topic: row.topic, description: row.description, icon: row.icon, accent: row.accent, questionCount: row.question_count });
export const mapSupabaseQuestion = (row: QuestionRow): QuizQuestion => ({ id: row.id, categoryId: row.category_id, difficulty: row.difficulty, prompt: row.prompt, options: row.options, correctOption: row.correct_option, explanation: row.explanation });
export const mapSupabaseScore = (row: ScoreRow): ScoreRecord => ({
  id: row.id,
  playerName: row.player_name,
  categoryId: row.category_id,
  score: row.score,
  total: row.total,
  durationSeconds: row.duration_seconds,
  createdAt: Date.parse(row.created_at),
  ...(row.difficulty === "Easy" || row.difficulty === "Medium" || row.difficulty === "Hard" ? { difficulty: row.difficulty } : {}),
});

export async function preserveLocalOnFailure<T>(operation: () => Promise<T>, localFallback: T) {
  try {
    return { value: await operation(), persisted: true };
  } catch {
    return { value: localFallback, persisted: false };
  }
}

const SCORE_COLUMNS = "id,player_name,category_id,difficulty,score,total,duration_seconds,created_at";

export async function loadQuizCategories() {
  const supabase = await getSupabase();
  if (!supabase) return [];
  const { data, error } = await withTimeout(supabase.from("categories").select("id,name,topic,description,icon,accent,question_count").order("name", { ascending: true }).limit(20));
  if (error) throw error;
  return (data as CategoryRow[]).map(mapSupabaseCategory);
}

export async function loadQuizQuestions() {
  const supabase = await getSupabase();
  if (!supabase) return [];
  const { data, error } = await withTimeout(supabase.from("questions").select("id,category_id,difficulty,prompt,options,correct_option,explanation").eq("is_active", true).limit(500));
  if (error) throw error;
  return (data as QuestionRow[]).map(mapSupabaseQuestion);
}

export async function loadLeaderboardScores() {
  const supabase = await getSupabase();
  if (!supabase) return [];
  const { data, error } = await withTimeout(supabase.from("player_scores").select(SCORE_COLUMNS).order("score", { ascending: false }).order("total", { ascending: false }).order("duration_seconds", { ascending: true }).limit(200));
  if (error) throw error;
  return (data as ScoreRow[]).map(mapSupabaseScore);
}

export async function createQuizSession(input: { playerName: string; categoryId: string; difficulty: Difficulty; questionCount: number }) {
  const supabase = await getSupabase();
  if (!supabase) return null;
  const { data, error } = await withTimeout(supabase.from("quiz_sessions").insert({ player_name: input.playerName, category_id: input.categoryId, difficulty: input.difficulty, question_count: input.questionCount }).select("id").single());
  if (error) throw error;
  return (data as { id: string }).id;
}

export async function saveQuizScore(input: { sessionId: string; playerName: string; categoryId: string; difficulty: Difficulty; score: number; total: number; durationSeconds: number }) {
  const supabase = await getSupabase();
  if (!supabase) return null;
  const completedAt = new Date().toISOString();
  const { error: updateError } = await withTimeout(supabase.from("quiz_sessions").update({ status: "completed", completed_at: completedAt }).eq("id", input.sessionId));
  if (updateError) throw updateError;
  const { data, error } = await withTimeout(supabase.from("player_scores").insert({ session_id: input.sessionId, player_name: input.playerName, category_id: input.categoryId, difficulty: input.difficulty, score: input.score, total: input.total, duration_seconds: input.durationSeconds }).select(SCORE_COLUMNS).single());
  if (error) throw error;
  return mapSupabaseScore(data as ScoreRow);
}

export function subscribeToLeaderboard(onInsert: (record: ScoreRecord) => void, onFailure?: () => void) {
  if (!isSupabaseReady) return () => undefined;
  let cancelled = false;
  let cleanup: (() => void) | null = null;
  void getSupabase().then((supabase) => {
    if (!supabase || cancelled) return;
    const channel = supabase.channel("f93-quiz-live-scores").on("postgres_changes", { event: "INSERT", schema: "public", table: "player_scores" }, (payload) => onInsert(mapSupabaseScore(payload.new as ScoreRow))).subscribe((status) => {
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") onFailure?.();
    });
    cleanup = () => { void supabase.removeChannel(channel); };
  });
  return () => {
    cancelled = true;
    cleanup?.();
  };
}
