import { useReducedMotion } from "framer-motion";
import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";

const HeroScene = lazy(() => import("./HeroScene"));

/** Static illustration shown while the 3D scene loads, when WebGL is missing, or with reduced motion. */
export function HeroIllustration() {
  return (
    <svg className="hero-illustration" viewBox="0 0 420 420" role="img" aria-label="Illustration : un noyau de connaissances entouré de cartes-questions">
      <defs>
        <radialGradient id="hi-core" cx="45%" cy="40%" r="60%">
          <stop offset="0%" stopColor="#9d8cff" />
          <stop offset="60%" stopColor="#4a3bb0" />
          <stop offset="100%" stopColor="#1b1650" />
        </radialGradient>
        <radialGradient id="hi-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#6a5cff" stopOpacity=".55" />
          <stop offset="100%" stopColor="#6a5cff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="hi-card" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0%" stopColor="#1f2446" />
          <stop offset="100%" stopColor="#0c0e20" />
        </linearGradient>
      </defs>
      <circle cx="210" cy="210" r="190" fill="url(#hi-glow)" />
      <ellipse cx="210" cy="210" rx="170" ry="62" fill="none" stroke="#42e8ff" strokeOpacity=".45" strokeWidth="1.4" transform="rotate(-14 210 210)" />
      <ellipse cx="210" cy="210" rx="184" ry="80" fill="none" stroke="#ff7cd9" strokeOpacity=".32" strokeWidth="1.2" transform="rotate(18 210 210)" />
      <polygon points="210,128 281,169 281,251 210,292 139,251 139,169" fill="url(#hi-core)" stroke="#42e8ff" strokeOpacity=".5" />
      <polygon points="210,128 281,169 210,210" fill="#ffffff" fillOpacity=".08" />
      <polygon points="139,251 210,210 210,292" fill="#000" fillOpacity=".18" />
      {[
        { x: 40, y: 96, r: -12, c: "#42e8ff", l: "?" },
        { x: 318, y: 70, r: 10, c: "#ab8cff", l: "A" },
        { x: 334, y: 262, r: -8, c: "#ff7cd9", l: "B" },
        { x: 52, y: 278, r: 12, c: "#55e2ad", l: "✓" },
      ].map((card) => (
        <g key={card.l} transform={`rotate(${card.r} ${card.x + 26} ${card.y + 34})`}>
          <rect x={card.x} y={card.y} width="52" height="68" rx="9" fill="url(#hi-card)" stroke={card.c} strokeOpacity=".8" />
          <text x={card.x + 26} y={card.y + 42} textAnchor="middle" fontFamily="Space Grotesk, Inter, sans-serif" fontWeight="700" fontSize="26" fill={card.c}>{card.l}</text>
        </g>
      ))}
    </svg>
  );
}

class SceneBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function supportsWebGL() {
  if (typeof window === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

export default function Hero3D() {
  const reduceMotion = useReducedMotion();
  const holder = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [pageVisible, setPageVisible] = useState(() => typeof document === "undefined" || !document.hidden);
  const [webgl] = useState(supportsWebGL);

  useEffect(() => {
    const element = holder.current;
    if (!element || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      setInView(entry.isIntersecting);
      if (entry.isIntersecting) setHasLoaded(true);
    }, { rootMargin: "120px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onVisibility = () => setPageVisible(!document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  // Phones and data-saver get the drawn illustration (it still floats): the WebGL scene costs battery and data there.
  const [roomy] = useState(() => {
    if (typeof window === "undefined") return true;
    const saveData = Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData);
    return !saveData && !window.matchMedia?.("(max-width: 640px), (max-height: 500px)").matches;
  });
  const use3D = webgl && !reduceMotion && roomy;

  return (
    <div ref={holder} className="hero-stage" aria-hidden="true">
      <div className="hero-stage-glow" />
      {use3D && hasLoaded ? (
        <SceneBoundary fallback={<HeroIllustration />}>
          <Suspense fallback={<HeroIllustration />}>
            <HeroScene active={inView && pageVisible} />
          </Suspense>
        </SceneBoundary>
      ) : (
        <HeroIllustration />
      )}
    </div>
  );
}
