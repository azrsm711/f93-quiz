import { ArrowLeft, Copy, Download, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useLocation } from "wouter";
import { DIFFICULTIES, validateQuestion, type Difficulty, type QuizQuestion } from "@shared/quiz";
import { seedCategories, seedQuestions } from "@/lib/quizSeed";
import { copyText } from "@/lib/report";
import { downloadText } from "@/lib/history";
import { readJson, writeJson } from "@/lib/storage";

/**
 * Development-only question editor (route /editeur, never in production builds).
 * Exports JSON in the exact `QuizQuestion` shape used by quizSeed.ts and by « Importer un pack ».
 */
const DRAFTS_KEY = "f93-quiz-editor-drafts";
const LETTERS = ["a", "b", "c", "d"];

type Draft = { id: string; categoryId: string; difficulty: Difficulty; prompt: string; options: string[]; correctOption: string; explanation: string; source?: string };

const emptyDraft = (categoryId: string, number: number): Draft => ({ id: `${categoryId}-${number}`, categoryId, difficulty: "Easy", prompt: "", options: ["", "", "", ""], correctOption: "a", explanation: "" });

const toQuestion = (draft: Draft): QuizQuestion => ({
  id: draft.id.trim(),
  categoryId: draft.categoryId,
  difficulty: draft.difficulty,
  prompt: draft.prompt.trim(),
  options: draft.options.map((label, index) => ({ id: LETTERS[index], label: label.trim() })).filter((option) => option.label),
  correctOption: draft.correctOption,
  explanation: draft.explanation.trim(),
  ...(draft.source?.trim() ? { source: draft.source.trim() } : {}),
});

const fromQuestion = (question: QuizQuestion): Draft => ({ id: question.id, categoryId: question.categoryId, difficulty: question.difficulty, prompt: question.prompt, options: LETTERS.map((letter) => question.options.find((option) => option.id === letter)?.label ?? ""), correctOption: question.correctOption, explanation: question.explanation, source: question.source ?? "" });

export default function Editor() {
  const [, navigate] = useLocation();
  const [drafts, setDrafts] = useState<Draft[]>(() => readJson<Draft[]>(DRAFTS_KEY, []));
  const [current, setCurrent] = useState<Draft>(() => emptyDraft(seedCategories[0].id, 1));
  const [editingIndex, setEditingIndex] = useState<number | null>(null);

  useEffect(() => { writeJson(DRAFTS_KEY, drafts); }, [drafts]);

  const questions = useMemo(() => drafts.map(toQuestion), [drafts]);
  const check = validateQuestion(toQuestion(current));
  const allIds = new Set([...seedQuestions.map((question) => question.id), ...drafts.filter((_, index) => index !== editingIndex).map((draft) => draft.id)]);
  const duplicate = allIds.has(current.id.trim());
  const json = JSON.stringify({ questions }, null, 2);

  const nextNumber = (categoryId: string) => {
    const used = [...allIds].filter((id) => id.startsWith(`${categoryId}-`)).map((id) => Number(id.split("-").pop())).filter(Number.isFinite);
    return (used.length ? Math.max(...used) : 0) + 1;
  };

  const save = () => {
    if (!check.question || duplicate) return;
    setDrafts((list) => editingIndex === null ? [...list, current] : list.map((draft, index) => (index === editingIndex ? current : draft)));
    setEditingIndex(null);
    setCurrent(emptyDraft(current.categoryId, nextNumber(current.categoryId) + (editingIndex === null ? 1 : 0)));
    toast.success("Question enregistrée dans les brouillons.");
  };

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setCurrent((draft) => ({ ...draft, [key]: value }));

  return (
    <main className="quiz-app-shell editor-page">
      <div className="data-layout">
        <div className="data-heading">
          <div><p className="eyebrow">Outil de développement</p><h1>Éditeur de questions</h1><p>Rédigez des questions, puis exportez un JSON compatible avec <code>quizSeed.ts</code> et « Importer un pack ». Les brouillons restent dans ce navigateur. Le contenu clinique doit venir de vos notes de cours F93.</p></div>
          <button className="secondary-button compact" onClick={() => navigate("/")}><ArrowLeft size={16} />Retour au quiz</button>
        </div>
        <div className="editor-grid">
          <form className="glass-panel editor-form" onSubmit={(event) => { event.preventDefault(); save(); }}>
            <div className="editor-row">
              <label><span>Catégorie</span><select value={current.categoryId} onChange={(event) => setCurrent((draft) => ({ ...draft, categoryId: event.target.value, id: editingIndex === null ? `${event.target.value}-${nextNumber(event.target.value)}` : draft.id }))}>{seedCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
              <label><span>Niveau</span><select value={current.difficulty} onChange={(event) => set("difficulty", event.target.value as Difficulty)}>{DIFFICULTIES.map((item) => <option key={item}>{item}</option>)}</select></label>
              <label><span>Identifiant</span><input className="player-input" value={current.id} onChange={(event) => set("id", event.target.value)} aria-invalid={duplicate} /></label>
            </div>
            {duplicate && <p className="field-error">Cet identifiant existe déjà.</p>}
            <label><span>Énoncé</span><textarea className="player-input" rows={3} value={current.prompt} onChange={(event) => set("prompt", event.target.value)} /></label>
            {current.options.map((label, index) => (
              <div key={LETTERS[index]} className="editor-option">
                <label className="check-row"><input type="radio" name="correct" checked={current.correctOption === LETTERS[index]} onChange={() => set("correctOption", LETTERS[index])} /><span>Bonne réponse</span></label>
                <label><span>Réponse {LETTERS[index].toUpperCase()}</span><input className="player-input" value={label} onChange={(event) => set("options", current.options.map((item, optionIndex) => (optionIndex === index ? event.target.value : item)))} /></label>
              </div>
            ))}
            <label><span>Explication</span><textarea className="player-input" rows={3} value={current.explanation} onChange={(event) => set("explanation", event.target.value)} /></label>
            <label><span>Source (chapitre / page du cours, facultatif)</span><input className="player-input" value={current.source ?? ""} onChange={(event) => set("source", event.target.value)} maxLength={200} /></label>
            <p className={check.question ? "field-help" : "field-error"} role="status">{check.question ? "Question valide." : `À compléter : ${check.error}`}</p>
            <button type="submit" className="primary-button compact" disabled={!check.question || duplicate}><Plus size={16} />{editingIndex === null ? "Ajouter aux brouillons" : "Mettre à jour"}</button>
          </form>
          <div className="glass-panel editor-list">
            <h2>Brouillons ({drafts.length})</h2>
            <ul>
              {drafts.map((draft, index) => <li key={`${draft.id}-${index}`}><button type="button" className="inline-link" onClick={() => { setEditingIndex(index); setCurrent(draft); }}>{draft.id} · {draft.prompt.slice(0, 60) || "(sans énoncé)"}</button><button type="button" className="icon-button" aria-label={`Supprimer ${draft.id}`} onClick={() => setDrafts((list) => list.filter((_, itemIndex) => itemIndex !== index))}><Trash2 size={15} /></button></li>)}
            </ul>
            <div className="history-tools">
              <button type="button" className="secondary-button compact" onClick={() => setDrafts((list) => [...list, ...seedQuestions.filter((question) => !list.some((draft) => draft.id === question.id)).map(fromQuestion)])}>Charger les questions actuelles</button>
              <button type="button" className="secondary-button compact" disabled={!drafts.length} onClick={() => void copyText(json).then((ok) => toast[ok ? "success" : "error"](ok ? "JSON copié." : "Copie impossible."))}><Copy size={15} />Copier le JSON</button>
              <button type="button" className="secondary-button compact" disabled={!drafts.length} onClick={() => downloadText("f93-questions.json", json, "application/json")}><Download size={15} />Télécharger</button>
            </div>
            <pre className="editor-json" tabIndex={0} aria-label="Aperçu du JSON exporté">{json}</pre>
          </div>
        </div>
      </div>
    </main>
  );
}
