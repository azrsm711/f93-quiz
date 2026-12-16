import { ArrowRight, Compass } from "lucide-react";
import { useLocation } from "wouter";

export default function NotFound() {
  const [, setLocation] = useLocation();
  return (
    <main className="quiz-app-shell not-found">
      <div className="empty-state glass-panel">
        <Compass size={30} />
        <h1>Page introuvable</h1>
        <span>Cette adresse n’existe pas dans F93 Quiz.</span>
        <button type="button" className="primary-button compact" onClick={() => setLocation("/")}>Retour au quiz <ArrowRight size={16} /></button>
      </div>
    </main>
  );
}
