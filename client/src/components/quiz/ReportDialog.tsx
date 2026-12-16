import { Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { QuizQuestion } from "@shared/quiz";
import { buildErrorReport, copyText } from "@/lib/report";
import Modal from "./Modal";

/** « Signaler une erreur »: prepares a text report and copies it. Nothing is sent by the app. */
export default function ReportDialog({ question, categoryName, onClose }: { question: QuizQuestion | null; categoryName?: string; onClose: () => void }) {
  const [note, setNote] = useState("");
  useEffect(() => { if (question) setNote(""); }, [question?.id]);
  if (!question) return <Modal open={false} onClose={onClose} title="Signaler une erreur"><span /></Modal>;
  const report = buildErrorReport(question, note, { categoryName });
  const copy = async () => {
    if (await copyText(report)) {
      toast.success("Signalement copié. Collez-le dans un courriel ou un message au responsable du quiz.");
      onClose();
    } else toast.error("La copie a échoué : sélectionnez le texte et copiez-le vous-même.");
  };
  return (
    <Modal open onClose={onClose} title="Signaler une erreur" footer={<button type="button" className="primary-button compact" onClick={() => void copy()}><Copy size={16} />Copier le signalement</button>}>
      <p className="modal-note">Décrivez le problème (réponse contestée, faute, explication floue). Le texte est copié dans le presse-papiers : rien n’est envoyé automatiquement.</p>
      <label className="field-label" htmlFor="report-note">Votre remarque</label>
      <textarea id="report-note" className="player-input report-note" rows={3} maxLength={600} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Ex. : la bonne réponse devrait être…" />
      <label className="field-label" htmlFor="report-preview">Aperçu</label>
      <textarea id="report-preview" className="player-input report-preview" rows={7} readOnly value={report} />
    </Modal>
  );
}
