import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

describe("accessibility implementation guards", () => {
  it("keeps visible focus styling and reduced-motion protection in the quiz theme", async () => {
    const css = await readFile(new URL("../client/src/index.css", import.meta.url), "utf8");
    expect(css).toContain("button:focus-visible, input:focus-visible");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
  });

  it("keeps semantic difficulty controls and an accessible quiz-progress label", async () => {
    const page = await readFile(new URL("../client/src/pages/Home.tsx", import.meta.url), "utf8");
    expect(page).toContain('role="radiogroup"');
    expect(page).toContain('role="radio"');
    expect(page).toContain("aria-checked={difficulty === option.value}");
    expect(page).toContain("aria-label={`Question ${questionIndex + 1} sur ${sessionQuestions.length}`}");
  });
});
