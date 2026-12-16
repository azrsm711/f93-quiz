export type StepArtKind = "target" | "timer" | "chart";

/** Small line drawings for the "Comment ça marche" steps. Colour comes from `currentColor`. */
export default function StepArt({ kind }: { kind: StepArtKind }) {
  return (
    <svg className={`step-art step-art-${kind}`} viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {kind === "target" && (
        <g>
          <circle cx="32" cy="32" r="15" />
          <circle cx="32" cy="32" r="8" />
          <circle cx="32" cy="32" r="1.8" fill="currentColor" stroke="none" />
          <path d="M43 21 L 50 14 M 45 14 H 50 V 19" />
        </g>
      )}
      {kind === "timer" && (
        <g>
          <circle cx="32" cy="35" r="15" />
          <path d="M32 35 V 26 M 32 35 L 38 39 M 27 14 H 37 M 32 14 V 20" />
        </g>
      )}
      {kind === "chart" && (
        <g>
          <path d="M14 48 H 50" />
          <path d="M19 42 V 35 M 28 42 V 29 M 37 42 V 24 M 46 42 V 18" />
          <path d="M17 29 L 27 22 L 36 25 L 48 13" strokeDasharray="2 3" />
        </g>
      )}
    </svg>
  );
}
