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
  // Cream paper with a keylime panel and forest-green ink, like the site.
  ctx.fillStyle = "#fffefc";
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = "#e1f4df";
  const inset = 54 * u;
  const radius = 28 * u;
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") ctx.roundRect(inset, inset, size - inset * 2, size - inset * 2, radius);
  else ctx.rect(inset, inset, size - inset * 2, size - inset * 2);
  ctx.fill();

  const serif = (weight: number, px: number, italic = false) => `${italic ? "italic " : ""}${weight} ${px * u}px "Cormorant Garamond", Georgia, serif`;
  const sans = (weight: number, px: number) => `${weight} ${px * u}px "Inter Variable", Inter, system-ui, sans-serif`;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#0f3e17";
  ctx.font = sans(600, 26);
  ctx.fillText("F93 QUIZ  ·  RÉVISION CLINIQUE", 120 * u, 170 * u);

  ctx.font = serif(300, 300);
  ctx.fillText(`${input.percentage}%`, 104 * u, 500 * u);

  ctx.fillStyle = "#222222";
  ctx.font = sans(400, 48);
  ctx.fillText(`${input.score} / ${input.total} bonnes réponses`, 120 * u, 600 * u);

  ctx.fillStyle = "#0f3e17";
  ctx.font = serif(300, 72, true);
  ctx.fillText(input.gradeLabel, 120 * u, 700 * u);

  ctx.fillStyle = "#2f3b31";
  ctx.font = sans(400, 34);
  const details = `${input.categoryName}${input.difficulty ? ` · ${input.difficulty}` : ""}`;
  ctx.fillText(details.length > 44 ? `${details.slice(0, 43)}…` : details, 120 * u, 800 * u);
  ctx.fillText(`Durée ${input.duration} · ${input.dateLabel}`, 120 * u, 852 * u);

  ctx.fillStyle = "#b1dbb8";
  ctx.fillRect(120 * u, 920 * u, 840 * u, 8 * u);
  ctx.fillStyle = "#0f3e17";
  ctx.fillRect(120 * u, 920 * u, 840 * u * Math.max(0, Math.min(1, input.percentage / 100)), 8 * u);
  return canvas;
}

export function canvasToBlob(canvas: HTMLCanvasElement) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob((blob) => resolve(blob), "image/png"));
}
