export type ShareCardInput = { score: number; total: number; percentage: number; gradeLabel: string; categoryName: string; difficulty?: string; duration: string; dateLabel: string };

export function shareText(input: ShareCardInput) {
  return `J’ai obtenu ${input.score}/${input.total} (${input.percentage} %) en ${input.categoryName}${input.difficulty ? ` · ${input.difficulty}` : ""} sur F93 Quiz.`;
}

/** Draws a 1080×1080 result card (no external images, so the canvas is never tainted). */
export function drawShareCard(input: ShareCardInput, size = 1080): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const u = size / 1080;
  const background = ctx.createLinearGradient(0, 0, size, size);
  background.addColorStop(0, "#0b1030");
  background.addColorStop(0.55, "#120b2b");
  background.addColorStop(1, "#2a0d3a");
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, size, size);
  const glow = ctx.createRadialGradient(size * 0.8, size * 0.18, 10, size * 0.8, size * 0.18, size * 0.6);
  glow.addColorStop(0, "rgba(66,232,255,.35)");
  glow.addColorStop(1, "rgba(66,232,255,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  const font = (weight: number, px: number) => `${weight} ${px * u}px "Space Grotesk", Inter, system-ui, sans-serif`;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#42e8ff";
  ctx.font = font(700, 34);
  ctx.fillText("F93 QUIZ · RÉVISION CLINIQUE", 90 * u, 140 * u);

  ctx.fillStyle = "#f8fbff";
  ctx.font = font(700, 260);
  ctx.fillText(`${input.percentage}%`, 80 * u, 470 * u);

  ctx.font = font(600, 64);
  ctx.fillText(`${input.score} / ${input.total} bonnes réponses`, 90 * u, 590 * u);

  ctx.fillStyle = "#c9b8ff";
  ctx.font = font(600, 48);
  ctx.fillText(input.gradeLabel, 90 * u, 680 * u);

  ctx.fillStyle = "#a8b1c8";
  ctx.font = font(500, 40);
  const details = `${input.categoryName}${input.difficulty ? ` · ${input.difficulty}` : ""}`;
  ctx.fillText(details.length > 44 ? `${details.slice(0, 43)}…` : details, 90 * u, 800 * u);
  ctx.fillText(`Durée ${input.duration} · ${input.dateLabel}`, 90 * u, 860 * u);

  const bar = ctx.createLinearGradient(90 * u, 0, 990 * u, 0);
  bar.addColorStop(0, "#41eafe");
  bar.addColorStop(0.55, "#ad88ff");
  bar.addColorStop(1, "#ff70d5");
  ctx.fillStyle = "rgba(255,255,255,.1)";
  ctx.fillRect(90 * u, 940 * u, 900 * u, 18 * u);
  ctx.fillStyle = bar;
  ctx.fillRect(90 * u, 940 * u, 900 * u * Math.max(0, Math.min(1, input.percentage / 100)), 18 * u);
  return canvas;
}

export function canvasToBlob(canvas: HTMLCanvasElement) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob((blob) => resolve(blob), "image/png"));
}
