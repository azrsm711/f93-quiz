import type { QuizCategory } from "@shared/quiz";
import { Activity, Brain, Heart, Layers, ShieldCheck, Stethoscope } from "lucide-react";

export const iconFor = (icon: QuizCategory["icon"]) => {
  const icons = { heart: Heart, activity: Activity, brain: Brain, shield: ShieldCheck, stethoscope: Stethoscope, layers: Layers };
  return icons[icon] ?? Stethoscope;
};
