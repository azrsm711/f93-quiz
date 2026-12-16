import { ArrowLeft, ArrowRight, Check, RotateCcw, X } from "lucide-react";
import { useEffect, useState } from "react";
import { letterFor, type QuizQuestion } from "@shared/quiz";

/**
 * Flashcard review: front = question and choices, back = right answer + explanation. No timer.
 * « Je savais » / « À revoir » feed the spaced-repetition boxes.
 */
export default function Flashcards({ questions, categoryName, onResult, onExit }: { questions: QuizQuestion[]; categoryName: (id: string) => string; onResult: (questionId: string, known: boolean) => void; onExit: () => void }) {
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [done, setDone] = useState<Record<string, boolean>>({});
  const card = questions[index];

  useEffect(() => setFlipped(false), [index]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.closest("dialog[open]"))) return;
      if (event.key === " " && target?.tagName !== "BUTTON") { event.preventDefault(); setFlipped((value) => !value); }
      if (event.key === "ArrowRight") setIndex((value) => Math.min(questions.length - 1, value + 1));
      if (event.key === "ArrowLeft") setIndex((value) => Math.max(0, value - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [questions.length]);

  if (!card) return <div className="empty-state"><Check size={26} /><strong>Aucune carte à revoir.</strong><span>Marquez des questions « À revoir » ou faites quelques séries : vos erreurs apparaîtront ici.</span><button className="secondary-button" onClick={onExit}>Retour</button></div>;

  const right = card.options.find((option) => option.id === card.correctOption);
  const answer = (known: boolean) => {
    onResult(card.id, known);
    setDone((current) => ({ ...current, [card.id]: known }));
    if (index < questions.length - 1) setIndex(index + 1);
    else setFlipped(false);
  };
  const reviewed = Object.keys(done).length;

  return (
    <div className="flashcards">
      <div className="flash-top">
        <span>Carte {index + 1} / {questions.length}</span>
        <span>{reviewed} revue{reviewed > 1 ? "s" : ""} · {Object.values(done).filter(Boolean).length} sue{Object.values(done).filter(Boolean).length > 1 ? "s" : ""}</span>
      </div>
      <button type="button" className={`flash-card glass-panel ${flipped ? "is-flipped" : ""}`} onClick={() => setFlipped((value) => !value)} aria-label={flipped ? "Carte retournée : réponse visible. Activer pour revoir la question." : "Retourner la carte pour voir la réponse"}>
        <span className="flash-face flash-front" aria-hidden={flipped}>
          <small>{categoryName(card.categoryId)} · {card.difficulty}</small>
          <strong className="scalable-text">{card.prompt}</strong>
          <ol>{card.options.map((option, optionIndex) => <li key={option.id}><b>{letterFor(optionIndex)}</b>{option.label}</li>)}</ol>
          <em><RotateCcw size={14} /> Retourner (Espace)</em>
        </span>
        <span className="flash-face flash-back" aria-hidden={!flipped}>
          <small>Bonne réponse</small>
          <strong className="scalable-text">{right?.label}</strong>
          <span className="scalable-text">{card.explanation}</span>
          {card.source && <small className="source-line">Source : {card.source}</small>}
        </span>
      </button>
      <div className="sr-only" aria-live="polite">{flipped ? `Bonne réponse : ${right?.label}. ${card.explanation}` : ""}</div>
      <div className="flash-actions">
        <button type="button" className="round-button" onClick={() => setIndex(Math.max(0, index - 1))} disabled={index === 0} aria-label="Carte précédente"><ArrowLeft size={18} /></button>
        <button type="button" className="secondary-button" onClick={() => answer(false)}><X size={16} />À revoir</button>
        <button type="button" className="primary-button compact" onClick={() => answer(true)}><Check size={16} />Je savais</button>
        <button type="button" className="round-button" onClick={() => setIndex(Math.min(questions.length - 1, index + 1))} disabled={index === questions.length - 1} aria-label="Carte suivante"><ArrowRight size={18} /></button>
      </div>
      <button type="button" className="text-button" onClick={onExit}>Terminer la révision</button>
    </div>
  );
}
