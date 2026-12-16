import { readString, writeString } from "./storage";

export const PLAYER_NAME_KEY = "f93-quiz-player-name";
export const DEFAULT_PLAYER_NAME = "Joueur F93";
export const PLAYER_NAME_MIN = 2;
export const PLAYER_NAME_MAX = 24;

// Short list of insults (French and English) refused on the public leaderboard.
const BLOCKED_WORDS = ["merde", "putain", "connard", "connasse", "salope", "encule", "enculer", "nique", "niquer", "pute", "batard", "bite", "couille", "fuck", "shit", "bitch", "asshole", "dick", "cunt", "nazi", "hitler", "pd"];
// These are also refused when glued to other letters (they do not occur inside ordinary names).
const BLOCKED_INSIDE = ["fuck", "connard", "salope", "encule", "putain", "hitler", "asshole", "bitch"];

/** Lower-cases, removes accents and maps common look-alike digits/symbols to letters. */
export function normalizeForCheck(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/0/g, "o")
    .replace(/1/g, "i")
    .replace(/3/g, "e")
    .replace(/4/g, "a")
    .replace(/5/g, "s")
    .replace(/7/g, "t")
    .replace(/[@]/g, "a")
    .replace(/[$]/g, "s");
}

export function cleanPlayerName(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

export type NameCheck = { ok: true; value: string } | { ok: false; value: string; reason: string };

export function checkPlayerName(input: string): NameCheck {
  const value = cleanPlayerName(input);
  if (value.length < PLAYER_NAME_MIN) return { ok: false, value, reason: `Le nom doit contenir au moins ${PLAYER_NAME_MIN} caractères.` };
  if (value.length > PLAYER_NAME_MAX) return { ok: false, value, reason: `Le nom doit contenir au plus ${PLAYER_NAME_MAX} caractères.` };
  if (!/^[\p{L}\p{N} .'’_-]+$/u.test(value)) return { ok: false, value, reason: "Utilisez des lettres, des chiffres, des espaces ou . ' _ -" };
  if (!/[\p{L}\p{N}]/u.test(value)) return { ok: false, value, reason: "Le nom doit contenir au moins une lettre ou un chiffre." };
  const normalized = normalizeForCheck(value);
  const tokens = normalized.split(/[^a-z]+/).filter(Boolean);
  const compact = normalized.replace(/[^a-z]/g, "");
  if (tokens.some((token) => BLOCKED_WORDS.includes(token)) || BLOCKED_INSIDE.some((word) => compact.includes(word))) {
    return { ok: false, value, reason: "Ce nom n’est pas accepté sur le classement public." };
  }
  return { ok: true, value };
}

export function loadPlayerName() {
  const stored = readString(PLAYER_NAME_KEY);
  if (!stored) return DEFAULT_PLAYER_NAME;
  const cleaned = cleanPlayerName(stored).slice(0, 30);
  return cleaned || DEFAULT_PLAYER_NAME;
}

export function savePlayerName(name: string) {
  writeString(PLAYER_NAME_KEY, name.slice(0, 30));
}
