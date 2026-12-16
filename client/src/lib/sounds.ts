/** Short Web Audio tones and vibration patterns. Both are optional and fail silently. */
type Cue = "correct" | "wrong" | "tick" | "finish";

let context: AudioContext | null = null;

function audio() {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    context = context ?? new Ctor();
    if (context.state === "suspended") void context.resume();
    return context;
  } catch {
    return null;
  }
}

const TONES: Record<Cue, Array<[frequency: number, start: number, length: number]>> = {
  correct: [[660, 0, 0.12], [880, 0.11, 0.16]],
  wrong: [[220, 0, 0.22]],
  tick: [[1000, 0, 0.05]],
  finish: [[523, 0, 0.12], [659, 0.12, 0.12], [784, 0.24, 0.2]],
};

export function playCue(cue: Cue) {
  const ctx = audio();
  if (!ctx) return;
  const now = ctx.currentTime;
  for (const [frequency, start, length] of TONES[cue]) {
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = cue === "wrong" ? "triangle" : "sine";
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, now + start);
    gain.gain.exponentialRampToValueAtTime(0.12, now + start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + start + length);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(now + start);
    oscillator.stop(now + start + length + 0.02);
  }
}

const PATTERNS: Record<Cue, number | number[]> = { correct: 30, wrong: [60, 40, 60], tick: 15, finish: [40, 30, 40, 30, 80] };

export function vibrate(cue: Cue) {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") navigator.vibrate(PATTERNS[cue]);
  } catch {
    // Some browsers throw when vibration is blocked.
  }
}

export function feedback(cue: Cue, options: { sounds: boolean; haptics: boolean }) {
  if (options.sounds) playCue(cue);
  if (options.haptics) vibrate(cue);
}
