import { AlertTriangle, RotateCcw } from "lucide-react";
import { Component, ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="quiz-app-shell not-found">
          <div className="empty-state glass-panel" role="alert">
            <AlertTriangle size={40} />
            <h1>Une erreur inattendue est survenue.</h1>
            <span>Vos scores et révisions sont gardés sur cet appareil. Rechargez la page pour continuer.</span>
            {import.meta.env.DEV && <pre className="error-stack">{this.state.error?.stack}</pre>}
            <button type="button" onClick={() => window.location.reload()} className="primary-button compact">
              <RotateCcw size={16} />
              Recharger la page
            </button>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
