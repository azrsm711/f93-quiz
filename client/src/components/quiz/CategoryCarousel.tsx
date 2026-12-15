import type { QuizCategory } from "@shared/quiz";
import useEmblaCarousel from "embla-carousel-react";
import { useReducedMotion } from "framer-motion";
import { Activity, ArrowLeft, ArrowRight, Brain, Check, Heart, ShieldCheck, Stethoscope } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import CategoryArt from "./CategoryArt";

type EmblaApi = NonNullable<ReturnType<typeof useEmblaCarousel>[1]>;

export const iconFor = (icon: QuizCategory["icon"]) => {
  const icons = { heart: Heart, activity: Activity, brain: Brain, shield: ShieldCheck, stethoscope: Stethoscope };
  return icons[icon];
};

const AUTOPLAY_MS = 4200;

/**
 * Coverflow carousel of quiz categories. Swipe/drag, arrows, dots and keyboard arrows.
 * Autoplay only rotates the view (it never changes the selection), pauses on hover/focus,
 * stops for good after the first interaction, and is off with reduced motion.
 */
export default function CategoryCarousel({ categories, selectedId, onSelect }: { categories: QuizCategory[]; selectedId: string; onSelect: (category: QuizCategory) => void }) {
  const reduceMotion = useReducedMotion();
  const [viewportRef, api] = useEmblaCarousel({ loop: true, align: "center", skipSnaps: false, duration: 28 });
  const [snapIndex, setSnapIndex] = useState(0);
  const [snapCount, setSnapCount] = useState(0);
  const [paused, setPaused] = useState(false);
  const [interacted, setInteracted] = useState(false);
  const [onScreen, setOnScreen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Array<HTMLElement | null>>([]);

  useEffect(() => {
    const element = rootRef.current;
    if (!element || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting), { threshold: 0.35 });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const tween = useCallback((embla: EmblaApi) => {
    const engine = embla.internalEngine();
    const progress = embla.scrollProgress();
    const snaps = embla.scrollSnapList();
    snaps.forEach((snap, index) => {
      let diff = snap - progress;
      engine.slideRegistry[index]?.forEach((slideIndex) => {
        if (engine.options.loop) {
          engine.slideLooper.loopPoints.forEach((loopItem) => {
            const target = loopItem.target();
            if (slideIndex === loopItem.index && target !== 0) {
              const sign = Math.sign(target);
              if (sign === -1) diff = snap - (1 + progress);
              if (sign === 1) diff = snap + (1 - progress);
            }
          });
        }
        const offset = Math.max(-2, Math.min(2, diff * snaps.length));
        const distance = Math.abs(offset);
        const card = cardRefs.current[slideIndex];
        if (!card) return;
        const rotate = reduceMotion ? 0 : offset * -34;
        const depth = reduceMotion ? 0 : distance * -110;
        card.style.transform = `rotateY(${rotate.toFixed(2)}deg) translateZ(${depth.toFixed(1)}px) scale(${(1 - Math.min(distance, 1.4) * 0.1).toFixed(3)})`;
        card.style.opacity = `${Math.max(0.42, 1 - distance * 0.38).toFixed(3)}`;
        card.style.zIndex = `${10 - Math.round(distance * 3)}`;
      });
    });
  }, [reduceMotion]);

  useEffect(() => {
    if (!api) return;
    const sync = () => {
      setSnapIndex(api.selectedScrollSnap());
      setSnapCount(api.scrollSnapList().length);
    };
    const onScroll = () => tween(api);
    const stopAutoplay = () => setInteracted(true);
    sync();
    tween(api);
    api.on("select", sync).on("reInit", sync).on("reInit", onScroll).on("scroll", onScroll).on("slideFocus", onScroll).on("pointerDown", stopAutoplay);
    return () => {
      api.off("select", sync).off("reInit", sync).off("reInit", onScroll).off("scroll", onScroll).off("slideFocus", onScroll).off("pointerDown", stopAutoplay);
    };
  }, [api, tween]);

  useEffect(() => {
    if (!api || paused || interacted || reduceMotion || !onScreen) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) api.scrollNext();
    }, AUTOPLAY_MS);
    return () => window.clearInterval(timer);
  }, [api, paused, interacted, reduceMotion, onScreen]);

  const go = (direction: "prev" | "next") => {
    setInteracted(true);
    if (direction === "prev") api?.scrollPrev();
    else api?.scrollNext();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowLeft") { event.preventDefault(); go("prev"); }
    if (event.key === "ArrowRight") { event.preventDefault(); go("next"); }
  };

  const choose = (category: QuizCategory, index: number) => {
    setInteracted(true);
    onSelect(category);
    api?.scrollTo(index);
  };

  return (
    <div
      ref={rootRef}
      className="coverflow"
      role="region"
      aria-roledescription="carrousel"
      aria-label="Catégories cliniques"
      onKeyDown={onKeyDown}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      <div className="coverflow-viewport" ref={viewportRef}>
        <div className="coverflow-container">
          {categories.map((category, index) => {
            const Icon = iconFor(category.icon);
            const active = category.id === selectedId;
            return (
              <div className="coverflow-slide" key={category.id} role="group" aria-roledescription="diapositive" aria-label={`${index + 1} sur ${categories.length} : ${category.name}`}>
                <button
                  ref={(node) => { cardRefs.current[index] = node; }}
                  type="button"
                  className={`coverflow-card ${category.accent} ${active ? "coverflow-active" : ""}`}
                  aria-pressed={active}
                  onClick={() => choose(category, index)}
                >
                  <span className="coverflow-shine" aria-hidden="true" />
                  <span className="coverflow-top">
                    <span className="category-icon"><Icon size={22} /></span>
                    <span className={`coverflow-badge ${active ? "is-on" : ""}`}>{active ? <><Check size={13} /> Sélectionnée</> : `${category.questionCount} questions`}</span>
                  </span>
                  <CategoryArt icon={category.icon} className="coverflow-art" />
                  <span className="category-copy">
                    <small>{category.topic}</small>
                    <strong>{category.name}</strong>
                    <em>{category.description}</em>
                  </span>
                  <span className="coverflow-cta">{active ? "Axe choisi" : "Choisir cet axe"} <ArrowRight size={15} /></span>
                </button>
              </div>
            );
          })}
        </div>
      </div>
      <div className="coverflow-controls">
        <button type="button" className="round-button" onClick={() => go("prev")} aria-label="Catégorie précédente"><ArrowLeft size={18} /></button>
        <div className="coverflow-dots">
          {Array.from({ length: snapCount }).map((_, index) => (
            <button type="button" key={index} className={index === snapIndex ? "dot-active" : ""} aria-label={`Afficher ${categories[index]?.name ?? `la catégorie ${index + 1}`}`} aria-current={index === snapIndex ? "true" : undefined} onClick={() => { setInteracted(true); api?.scrollTo(index); }} />
          ))}
        </div>
        <button type="button" className="round-button" onClick={() => go("next")} aria-label="Catégorie suivante"><ArrowRight size={18} /></button>
      </div>
    </div>
  );
}
