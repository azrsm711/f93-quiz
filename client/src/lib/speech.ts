import { letterFor, type QuizQuestion } from "@shared/quiz";

export const speechSupported = () => typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";

/** Best French voice available on the device (fr-CA first, then any fr-*). */
export function pickFrenchVoice(voices: SpeechSynthesisVoice[]) {
  const french = voices.filter((voice) => voice.lang?.toLowerCase().startsWith("fr"));
  return french.find((voice) => voice.lang.toLowerCase() === "fr-ca") ?? french.find((voice) => voice.lang.toLowerCase() === "fr-fr") ?? french[0] ?? null;
}

export function questionSpeechText(question: QuizQuestion) {
  const options = question.options.map((option, index) => `Réponse ${letterFor(index)} : ${option.label}.`).join(" ");
  return `${question.prompt} ${options}`;
}

export function speak(text: string, onEnd?: () => void) {
  if (!speechSupported()) return false;
  const synth = window.speechSynthesis;
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "fr-CA";
  const voice = pickFrenchVoice(synth.getVoices());
  if (voice) {
    utterance.voice = voice;
    utterance.lang = voice.lang;
  }
  utterance.rate = 0.95;
  utterance.onend = () => onEnd?.();
  utterance.onerror = () => onEnd?.();
  synth.speak(utterance);
  return true;
}

export function stopSpeaking() {
  if (speechSupported()) window.speechSynthesis.cancel();
}
