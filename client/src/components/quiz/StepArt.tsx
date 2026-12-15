export type StepArtKind = "target" | "timer" | "chart";

/** Tiny original illustrations for the "Comment ça marche" steps. */
export default function StepArt({ kind }: { kind: StepArtKind }) {
  return (
    <svg className={`step-art step-art-${kind}`} viewBox="0 0 64 64" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <defs>
        <linearGradient id={`step-${kind}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#42e8ff" />
          <stop offset="100%" stopColor="#ab8cff" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="16" fill="#ffffff" fillOpacity=".04" stroke={`url(#step-${kind})`} strokeOpacity=".5" />
      {kind === "target" && (
        <g stroke={`url(#step-${kind})`} strokeWidth="2.6">
          <circle cx="32" cy="32" r="16" />
          <circle cx="32" cy="32" r="9" />
          <circle cx="32" cy="32" r="2.5" fill="#42e8ff" />
          <path d="M44 20 L 52 12 M 46 12 H 52 V 18" />
        </g>
      )}
      {kind === "timer" && (
        <g stroke={`url(#step-${kind})`} strokeWidth="2.6">
          <circle cx="32" cy="35" r="16" />
          <path d="M32 35 V 26 M 32 35 L 39 39 M 27 13 H 37 M 32 13 V 19" />
          <path className="step-art-sweep" d="M32 19 A 16 16 0 0 1 48 35" strokeOpacity=".9" />
        </g>
      )}
      {kind === "chart" && (
        <g stroke={`url(#step-${kind})`} strokeWidth="2.6">
          <path d="M14 48 H 50" strokeOpacity=".5" />
          <path d="M18 42 V 34 M 28 42 V 28 M 38 42 V 22 M 48 42 V 16" strokeWidth="5" />
          <path d="M16 30 L 27 22 L 36 25 L 50 12" strokeOpacity=".7" />
        </g>
      )}
    </svg>
  );
}
