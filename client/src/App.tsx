import { lazy, Suspense } from "react";
import { useLocation } from "wouter";
import { Toaster } from "@/components/ui/sonner";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { viewForPath } from "./lib/routes";
import Home from "./pages/Home";
import NotFound from "./pages/NotFound";

// Development-only question editor: the import is dropped from production builds.
const Editor = import.meta.env.DEV ? lazy(() => import("./pages/Editor")) : null;

function Routes() {
  const [location] = useLocation();
  if (Editor && location.replace(/\/+$/, "") === "/editeur") return <Suspense fallback={null}><Editor /></Suspense>;
  // One Home instance serves every quiz address, so a running series survives a visit to the leaderboard.
  return viewForPath(location) ? <Home /> : <NotFound />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <Toaster />
        <Routes />
      </ThemeProvider>
    </ErrorBoundary>
  );
}
