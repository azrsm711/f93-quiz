import type { QuizCategory } from "@shared/quiz";

/** Small decorative line illustrations, one per clinical axis. Colour comes from `currentColor`. */
export default function CategoryArt({ icon, className }: { icon: QuizCategory["icon"]; className?: string }) {
  const common = { className, viewBox: "0 0 200 120", fill: "none", stroke: "currentColor", strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  switch (icon) {
    case "heart":
      return (
        <svg {...common}>
          <path d="M100 98 C 60 72, 46 50, 58 34 C 68 21, 88 24, 100 40 C 112 24, 132 21, 142 34 C 154 50, 140 72, 100 98 Z" strokeOpacity=".35" strokeWidth="2" />
          <path d="M8 62 H 62 L 72 44 L 84 86 L 96 30 L 108 74 L 118 62 H 192" strokeWidth="3" />
          <circle cx="96" cy="30" r="3.5" fill="currentColor" stroke="none" />
        </svg>
      );
    case "stethoscope":
      return (
        <svg {...common}>
          {[16, 30, 44].map((r) => <circle key={r} cx="146" cy="74" r={r} strokeOpacity={0.5 - r / 140} strokeWidth="1.5" />)}
          <path d="M40 14 V 44 C 40 64, 78 64, 78 44 V 14" strokeWidth="3" />
          <path d="M59 62 V 84 C 59 104, 120 104, 132 84" strokeWidth="3" />
          <circle cx="146" cy="74" r="8" strokeWidth="3" />
        </svg>
      );
    case "activity":
      return (
        <svg {...common}>
          {[0, 1, 2].map((row) => (
            <path key={row} d={`M6 ${40 + row * 22} C 36 ${20 + row * 22}, 56 ${60 + row * 22}, 86 ${40 + row * 22} S 136 ${20 + row * 22}, 166 ${40 + row * 22} S 190 ${52 + row * 22}, 196 ${40 + row * 22}`} strokeWidth={row === 1 ? 3 : 1.6} strokeOpacity={row === 1 ? 1 : 0.4} />
          ))}
        </svg>
      );
    case "brain": {
      const nodes = [[30, 30], [70, 18], [112, 34], [158, 22], [48, 72], [96, 66], [140, 76], [176, 58], [76, 102], [126, 104]];
      const links = [[0, 1], [1, 2], [2, 3], [0, 4], [1, 5], [2, 5], [2, 6], [3, 7], [4, 5], [5, 6], [6, 7], [4, 8], [5, 8], [5, 9], [6, 9]];
      return (
        <svg {...common}>
          {links.map(([a, b]) => <line key={`${a}-${b}`} x1={nodes[a][0]} y1={nodes[a][1]} x2={nodes[b][0]} y2={nodes[b][1]} strokeWidth="1.5" strokeOpacity=".45" />)}
          {nodes.map(([x, y], index) => <circle key={index} cx={x} cy={y} r={index === 5 ? 6 : 3.5} fill="currentColor" stroke="none" fillOpacity={index === 5 ? 1 : 0.7} />)}
        </svg>
      );
    }
    case "shield":
      return (
        <svg {...common}>
          {[0, 1, 2, 3].map((col) => <path key={col} d={`M${16 + col * 46} 20 l 14 8 v 16 l -14 8 l -14 -8 v -16 z`} strokeWidth="1.2" strokeOpacity=".3" />)}
          <path d="M100 10 L 138 24 V 56 C 138 82, 120 100, 100 110 C 80 100, 62 82, 62 56 V 24 Z" strokeWidth="3" />
          <path d="M84 60 L 96 72 L 118 48" strokeWidth="3.5" />
        </svg>
      );
    case "layers":
      return (
        <svg {...common}>
          {[0, 1, 2].map((layer) => <path key={layer} d={`M100 ${18 + layer * 26} L 168 ${44 + layer * 26} L 100 ${70 + layer * 26} L 32 ${44 + layer * 26} Z`} strokeWidth={layer === 0 ? 3 : 1.6} strokeOpacity={layer === 0 ? 1 : 0.45 - layer * 0.1} />)}
        </svg>
      );
    default:
      return null;
  }
}
