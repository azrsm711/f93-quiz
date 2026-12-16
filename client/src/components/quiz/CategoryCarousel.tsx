import { questionCountLabel, type QuizCategory } from "@shared/quiz";
import useEmblaCarousel from "embla-carousel-react";
import { useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { useEffect, useState, type KeyboardEvent } from "react";
import CategoryArt from "./CategoryArt";
import { iconFor } from "./categoryIcons";

export { iconFor };

/**
 * Flat, calm carousel of quiz categories: a row of tinted cards that you swipe/drag, or move with the arrows,
 * the dots and the keyboard arrows. No autoplay and no 3D: the row only moves when the reader moves it.
 */
export default function CategoryCarousel({ categories, selectedId, onSelect }: { categories: QuizCategory[]; selectedId: string; onSelect: (category: QuizCategory) => void }) {
  const reduceMotion = useReducedMotion();
  const [viewportRef, api] = useEmblaCarousel({ loop: false, align: "start", containScroll: "trimSnaps", skipSnaps: false, duration: reduceMotion ? 10 : 26 });
  const [snapIndex, setSnapIndex] = useState(0);
  const [snapCount, setSnapCount] = useState(0);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  useEffect(() => {
    if (!api) return;
    const sync = () => {
      setSnapIndex(api.selectedScrollSnap());
      setSnapCount(api.scrollSnapList().length);
      setCanPrev(api.canScrollPrev());
      setCanNext(api.canScrollNext());
    };
    sync();
    api.on("select", sync).on("reInit", sync);
    return () => {
      api.off("select", sync).off("reInit", sync);
    };
  }, [api]);

  const go = (direction: "prev" | "next") => {
    if (direction === "prev") api?.scrollPrev();
    else api?.scrollNext();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowLeft") { event.preventDefault(); go("prev"); }
    if (event.key === "ArrowRight") { event.preventDefault(); go("next"); }
  };

  const choose = (category: QuizCategory, index: number) => {
    onSelect(category);
    if (!api) return;
    api.scrollTo(Math.min(index, Math.max(0, api.scrollSnapList().length - 1)));
  };

  return (
    <div className="coverflow" role="region" aria-roledescription="carrousel" aria-label="Catégories cliniques" onKeyDown={onKeyDown}>
      <div className="coverflow-viewport" ref={viewportRef}>
        <div className="coverflow-container">
          {categories.map((category, index) => {
            const Icon = iconFor(category.icon);
            const active = category.id === selectedId;
            return (
              <div className="coverflow-slide" key={category.id} role="group" aria-roledescription="diapositive" aria-label={`${index + 1} sur ${categories.length} : ${category.name}`}>
                <button type="button" className={`coverflow-card ${category.accent} ${active ? "coverflow-active" : ""}`} aria-pressed={active} onClick={() => choose(category, index)}>
                  <span className="coverflow-top">
                    <span className="category-icon"><Icon size={20} strokeWidth={1.6} /></span>
                    <span className={`coverflow-badge ${active ? "is-on" : ""}`}>{active ? <><Check size={13} /> Sélectionnée</> : questionCountLabel(category.questionCount)}</span>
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
        <div className="coverflow-dots">
          {Array.from({ length: snapCount }).map((_, index) => (
            <button type="button" key={index} className={index === snapIndex ? "dot-active" : ""} aria-label={`Faire défiler jusqu’à la position ${index + 1} sur ${snapCount}`} aria-current={index === snapIndex ? "true" : undefined} onClick={() => api?.scrollTo(index)} />
          ))}
        </div>
        <div className="coverflow-arrows">
          <button type="button" className="round-button" onClick={() => go("prev")} disabled={!canPrev} aria-label="Catégorie précédente"><ArrowLeft size={18} /></button>
          <button type="button" className="round-button" onClick={() => go("next")} disabled={!canNext} aria-label="Catégorie suivante"><ArrowRight size={18} /></button>
        </div>
      </div>
    </div>
  );
}
