import { useReducedMotion } from "framer-motion";
import { useCallback, useRef, type CSSProperties, type PointerEvent, type ReactNode } from "react";

const finePointer = () => typeof window !== "undefined" && window.matchMedia?.("(hover: hover) and (pointer: fine)").matches;

/**
 * Perspective tilt surface with a soft glare that follows the pointer.
 * Writes CSS variables only (no React re-render per move). Off for touch and reduced motion.
 */
export function TiltCard({ children, className, max = 6, style, ...rest }: { children: ReactNode; className?: string; max?: number; style?: CSSProperties } & React.HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  const reduceMotion = useReducedMotion();

  const onMove = useCallback((event: PointerEvent<HTMLDivElement>) => {
    if (reduceMotion || !finePointer()) return;
    const element = ref.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      element.style.setProperty("--ry", `${((x - 0.5) * max * 2).toFixed(2)}deg`);
      element.style.setProperty("--rx", `${((0.5 - y) * max * 2).toFixed(2)}deg`);
      element.style.setProperty("--gx", `${(x * 100).toFixed(1)}%`);
      element.style.setProperty("--gy", `${(y * 100).toFixed(1)}%`);
      element.dataset.tilting = "true";
    });
  }, [max, reduceMotion]);

  const onLeave = useCallback(() => {
    const element = ref.current;
    if (!element) return;
    cancelAnimationFrame(frame.current);
    element.style.setProperty("--rx", "0deg");
    element.style.setProperty("--ry", "0deg");
    delete element.dataset.tilting;
  }, []);

  return (
    <div ref={ref} className={`tilt-card ${className ?? ""}`} style={style} onPointerMove={onMove} onPointerLeave={onLeave} {...rest}>
      {children}
      <span className="tilt-glare" aria-hidden="true" />
    </div>
  );
}

/** Pulls its child gently toward the pointer. Off for touch and reduced motion. */
export function Magnetic({ children, strength = 0.28, className }: { children: ReactNode; strength?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduceMotion = useReducedMotion();

  const onMove = (event: PointerEvent<HTMLSpanElement>) => {
    if (reduceMotion || !finePointer()) return;
    const element = ref.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    element.style.setProperty("--mx", `${(dx * strength).toFixed(1)}px`);
    element.style.setProperty("--my", `${(dy * strength).toFixed(1)}px`);
  };
  const onLeave = () => {
    ref.current?.style.setProperty("--mx", "0px");
    ref.current?.style.setProperty("--my", "0px");
  };

  return <span ref={ref} className={`magnetic ${className ?? ""}`} onPointerMove={onMove} onPointerLeave={onLeave}>{children}</span>;
}
