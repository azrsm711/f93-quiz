import { Minus, Moon, Plus, Sun } from "lucide-react";
import { useTheme } from "@/contexts/ThemeContext";
import { clampTextScale, DAILY_GOAL_OPTIONS, TEXT_SCALE_MAX, TEXT_SCALE_MIN, TEXT_SCALE_STEP, type QuizSettings } from "@/lib/settings";
import { speechSupported } from "@/lib/speech";
import Modal from "./Modal";

function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (value: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="toggle-row">
      <span><strong>{label}</strong>{hint && <small>{hint}</small>}</span>
      <input type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <i aria-hidden="true" />
    </label>
  );
}

export default function SettingsDialog({ open, onClose, settings, onChange, onShowShortcuts }: { open: boolean; onClose: () => void; settings: QuizSettings; onChange: (next: Partial<QuizSettings>) => void; onShowShortcuts: () => void }) {
  const { theme, setTheme } = useTheme();
  const scale = settings.textScale;
  return (
    <Modal open={open} onClose={onClose} title="Réglages">
      <div className="settings-group">
        <span className="mini-label">Thème</span>
        <div className="segmented" role="radiogroup" aria-label="Thème">
          <button type="button" role="radio" aria-checked={theme === "dark"} className={theme === "dark" ? "is-on" : ""} onClick={() => setTheme("dark")}><Moon size={15} />Sombre</button>
          <button type="button" role="radio" aria-checked={theme === "light"} className={theme === "light" ? "is-on" : ""} onClick={() => setTheme("light")}><Sun size={15} />Clair</button>
        </div>
      </div>
      <div className="settings-group">
        <span className="mini-label" id="text-size-label">Taille du texte des questions</span>
        <div className="text-size-row" role="group" aria-labelledby="text-size-label">
          <button type="button" className="icon-button" onClick={() => onChange({ textScale: clampTextScale(scale - TEXT_SCALE_STEP) })} disabled={scale <= TEXT_SCALE_MIN} aria-label="Réduire le texte (A−)"><Minus size={16} /> A</button>
          <output aria-live="polite">{Math.round(scale * 100)} %</output>
          <button type="button" className="icon-button" onClick={() => onChange({ textScale: clampTextScale(scale + TEXT_SCALE_STEP) })} disabled={scale >= TEXT_SCALE_MAX} aria-label="Agrandir le texte (A+)"><Plus size={16} /> A</button>
        </div>
      </div>
      <div className="settings-group">
        <Toggle label="Sons" hint="Petits signaux pour bonne / mauvaise réponse" checked={settings.sounds} onChange={(sounds) => onChange({ sounds })} />
        <Toggle label="Vibrations" hint="Sur les téléphones qui le permettent" checked={settings.haptics} onChange={(haptics) => onChange({ haptics })} />
        <Toggle label="Demander ma confiance" hint="Sûr / Hésitant / Deviné avant de répondre" checked={settings.askConfidence} onChange={(askConfidence) => onChange({ askConfidence })} />
      </div>
      <div className="settings-group">
        <span className="mini-label">Objectif quotidien</span>
        <div className="segmented" role="radiogroup" aria-label="Objectif quotidien en questions">
          {DAILY_GOAL_OPTIONS.map((goal) => <button type="button" key={goal} role="radio" aria-checked={settings.dailyGoal === goal} className={settings.dailyGoal === goal ? "is-on" : ""} onClick={() => onChange({ dailyGoal: goal })}>{goal}</button>)}
        </div>
        <small className="modal-note">Questions par jour pour garder votre série de jours.</small>
      </div>
      <p className="modal-note">{speechSupported() ? "La lecture à voix haute utilise une voix française de votre appareil." : "La lecture à voix haute n’est pas disponible sur ce navigateur."}</p>
      <button type="button" className="text-button" onClick={() => { onClose(); onShowShortcuts(); }}>Voir les raccourcis clavier</button>
    </Modal>
  );
}
