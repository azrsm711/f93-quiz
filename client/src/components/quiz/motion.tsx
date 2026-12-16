import { animate, motion, useInView, useReducedMotion, type HTMLMotionProps } from "framer-motion";
import { useEffect, useRef, useState, type ReactNode } from "react";

/** Fades and lifts its content into place the first time it scrolls into view. */
export function Reveal({ children, delay = 0, className, as = "div", ...rest }: { children: ReactNode; delay?: number; className?: string; as?: "div" | "section" | "li" } & Omit<HTMLMotionProps<"div">, "children">) {
  const reduceMotion = useReducedMotion();
  const Tag = as === "section" ? motion.section : as === "li" ? motion.li : motion.div;
  return (
    <Tag
      className={className}
      initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.5, delay, ease: [0.22, 1, 0.36, 1] }}
      {...(rest as object)}
    >
      {children}
    </Tag>
  );
}

/** Counts up to `value` once visible. Respects reduced motion. */
export function AnimatedCounter({ value, suffix = "", duration = 1.2, className }: { value: number; suffix?: string; duration?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.6 });
  const reduceMotion = useReducedMotion();
  const [display, setDisplay] = useState(reduceMotion ? value : 0);

  useEffect(() => {
    if (!inView) return;
    if (reduceMotion) {
      setDisplay(value);
      return;
    }
    const controls = animate(0, value, { duration, ease: [0.16, 1, 0.3, 1], onUpdate: (latest) => setDisplay(Math.round(latest)) });
    return () => controls.stop();
  }, [inView, value, duration, reduceMotion]);

  return <span ref={ref} className={className}>{display}{suffix}</span>;
}
