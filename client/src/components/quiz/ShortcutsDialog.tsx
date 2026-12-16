import Modal from "./Modal";

const SHORTCUTS: Array<[keys: string[], label: string]> = [
  [["A", "B", "C", "D"], "Choisir une réponse (ou 1 à 4)"],
  [["Maj", "A…D"], "Barrer / rétablir une réponse"],
  [["Entrée", "→"], "Question suivante après la correction"],
  [["P"], "Mettre en pause / reprendre"],
  [["S", "H", "G"], "Confiance : sûr, hésitant, deviné (si activé)"],
  [["F"], "Indice 50/50 (une fois par série)"],
  [["L"], "Lire la question à voix haute"],
  [["M"], "Ajouter / retirer « À revoir »"],
  [["Espace"], "Retourner une carte mémoire"],
  [["?"], "Afficher cette aide"],
  [["Échap"], "Fermer une fenêtre"],
];

export default function ShortcutsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Raccourcis clavier">
      <dl className="shortcut-list">
        {SHORTCUTS.map(([keys, label]) => (
          <div key={label}>
            <dt>{keys.map((key, index) => <span key={key}>{index > 0 && <i> </i>}<kbd>{key}</kbd></span>)}</dt>
            <dd>{label}</dd>
          </div>
        ))}
      </dl>
      <p className="modal-note">Sur téléphone, glissez vers la gauche après la correction pour passer à la question suivante.</p>
    </Modal>
  );
}
