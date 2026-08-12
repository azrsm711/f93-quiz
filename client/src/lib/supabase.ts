import { createClient } from "@supabase/supabase-js";
import type { Difficulty, QuizCategory, QuizQuestion, ScoreRecord } from "@shared/quiz";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const isSupabaseReady = Boolean(url && key);
export const supabase = isSupabaseReady ? createClient(url!, key!, { auth: { persistSession: false } }) : null;

type CategoryRow = {
  id: string; name: string; topic: string; description: string; icon: QuizCategory["icon"]; accent: QuizCategory["accent"]; question_count: number;
};
type QuestionRow = {
  id: string; category_id: string; difficulty: Difficulty; prompt: string; options: QuizQuestion["options"]; correct_option: string; explanation: string;
};
type ScoreRow = {
  id: string; player_name: string; category_id: string; score: number; total: number; duration_seconds: number; created_at: string;
};

export const mapSupabaseCategory = (row: CategoryRow): QuizCategory => ({ id: row.id, name: row.name, topic: row.topic, description: row.description, icon: row.icon, accent: row.accent, questionCount: row.question_count });
export const mapSupabaseQuestion = (row: QuestionRow): QuizQuestion => ({ id: row.id, categoryId: row.category_id, difficulty: row.difficulty, prompt: row.prompt, options: row.options, correctOption: row.correct_option, explanation: row.explanation });
export const mapSupabaseScore = (row: ScoreRow): ScoreRecord => ({ id: row.id, playerName: row.player_name, categoryId: row.category_id, score: row.score, total: row.total, durationSeconds: row.duration_seconds, createdAt: Date.parse(row.created_at) });

export async function preserveLocalOnFailure<T>(operation: () => Promise<T>, localFallback: T) {
  try {
    return { value: await operation(), persisted: true };
  } catch {
    return { value: localFallback, persisted: false };
  }
}

export async function loadQuizCategories() {
  if (!supabase) return [];
  const { data, error } = await supabase.from("categories").select("id,name,topic,description,icon,accent,question_count").order("name", { ascending: true }).limit(20);
  if (error) throw error;
  return (data as CategoryRow[]).map(mapSupabaseCategory);
}

export async function loadQuizQuestions() {
  if (!supabase) return [];
  const { data, error } = await supabase.from("questions").select("id,category_id,difficulty,prompt,options,correct_option,explanation").eq("is_active", true).limit(100);
  if (error) throw error;
  return (data as QuestionRow[]).map(mapSupabaseQuestion);
}

export async function loadLeaderboardScores() {
  if (!supabase) return [];
  const { data, error } = await supabase.from("player_scores").select("id,player_name,category_id,score,total,duration_seconds,created_at").order("score", { ascending: false }).order("total", { ascending: false }).order("duration_seconds", { ascending: true }).limit(50);
  if (error) throw error;
  return (data as ScoreRow[]).map(mapSupabaseScore);
}

export async function createQuizSession(input: { playerName: string; categoryId: string; difficulty: Difficulty; questionCount: number }) {
  if (!supabase) return null;
  const { data, error } = await supabase.from("quiz_sessions").insert({ player_name: input.playerName, category_id: input.categoryId, difficulty: input.difficulty, question_count: input.questionCount }).select("id").single();
  if (error) throw error;
  return data.id as string;
}

export async function saveQuizScore(input: { sessionId: string; playerName: string; categoryId: string; difficulty: Difficulty; score: number; total: number; durationSeconds: number }) {
  if (!supabase) return null;
  const completedAt = new Date().toISOString();
  const { error: updateError } = await supabase.from("quiz_sessions").update({ status: "completed", completed_at: completedAt }).eq("id", input.sessionId);
  if (updateError) throw updateError;
  const { data, error } = await supabase.from("player_scores").insert({ session_id: input.sessionId, player_name: input.playerName, category_id: input.categoryId, difficulty: input.difficulty, score: input.score, total: input.total, duration_seconds: input.durationSeconds }).select("id,player_name,category_id,score,total,duration_seconds,created_at").single();
  if (error) throw error;
  return mapSupabaseScore(data as ScoreRow);
}

export function subscribeToLeaderboard(onInsert: (record: ScoreRecord) => void, onFailure?: () => void) {
  if (!supabase) return () => undefined;
  const channel = supabase.channel("f93-quiz-live-scores").on("postgres_changes", { event: "INSERT", schema: "public", table: "player_scores" }, (payload) => onInsert(mapSupabaseScore(payload.new as ScoreRow))).subscribe((status) => {
    if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") onFailure?.();
  });
  return () => { void supabase.removeChannel(channel); };
}
