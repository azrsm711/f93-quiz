import { FileUp, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { validateQuestionPack } from "@shared/quiz";
import type { ImportedPack } from "@/lib/questionBank";

const MAX_FILE_BYTES = 1_000_000;

/** Import a JSON question pack ({ questions: [...] } in the QuizQuestion shape). Stored on this device only. */
export default function ImportPack({ packs, onAdd, onRemove }: { packs: ImportedPack[]; onAdd: (pack: ImportedPack) => void; onRemove: (id: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [messages, setMessages] = useState<string[]>([]);
  const [status, setStatus] = useState("");

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setMessages([]);
    if (file.size > MAX_FILE_BYTES) { setStatus("Fichier trop volumineux (1 Mo au maximum)."); return; }
    let data: unknown;
    try {
      data = JSON.parse(await file.text());
    } catch {
      setStatus("Ce fichier n’est pas un JSON valide.");
      return;
    }
    const result = validateQuestionPack(data);
    setMessages(result.errors.slice(0, 8));
    if (!result.questions.length) { setStatus("Aucune question valide n’a été trouvée."); return; }
    const name = file.name.replace(/\.json$/i, "").slice(0, 60) || "Pack importé";
    onAdd({ id: `pack-${Date.now()}`, name, importedAt: Date.now(), categories: result.categories, questions: result.questions });
    setStatus(`${result.questions.length} question${result.questions.length > 1 ? "s" : ""} importée${result.questions.length > 1 ? "s" : ""} depuis « ${name} ».${result.errors.length ? ` ${result.errors.length} entrée(s) ignorée(s).` : ""}`);
    if (input.current) input.current.value = "";
  };

  return (
    <div className="import-pack">
      <p className="modal-note">Format : un fichier JSON <code>{"{ \"questions\": [ … ] }"}</code> où chaque question a <code>id</code>, <code>categoryId</code>, <code>difficulty</code> (Easy, Medium ou Hard), <code>prompt</code>, <code>options</code> (<code>id</code> + <code>label</code>), <code>correctOption</code> et <code>explanation</code> (et, si vous voulez, <code>source</code>). Les questions restent sur cet appareil.</p>
      <input ref={input} type="file" accept="application/json,.json" hidden tabIndex={-1} onChange={(event) => void onFile(event.target.files?.[0])} />
      <button type="button" className="secondary-button file-button" onClick={() => input.current?.click()}><FileUp size={16} />Importer un pack de questions</button>
      <p className="import-status" role="status" aria-live="polite">{status}</p>
      {messages.length > 0 && <ul className="import-errors">{messages.map((message) => <li key={message}>{message}</li>)}</ul>}
      {packs.length > 0 && (
        <ul className="pack-list">
          {packs.map((pack) => <li key={pack.id}><span><strong>{pack.name}</strong><small>{pack.questions.length} question{pack.questions.length > 1 ? "s" : ""} · {new Date(pack.importedAt).toLocaleDateString("fr-CA")}</small></span><button type="button" className="icon-button" onClick={() => onRemove(pack.id)} aria-label={`Retirer le pack ${pack.name}`}><Trash2 size={16} /></button></li>)}
        </ul>
      )}
    </div>
  );
}
