// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import { seedQuestions } from "../lib/quizSeed";

beforeAll(() => {
  const noop = () => undefined;
  window.matchMedia ??= ((query: string) => ({ matches: false, media: query, onchange: null, addListener: noop, removeListener: noop, addEventListener: noop, removeEventListener: noop, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
  class Observer { observe = noop; unobserve = noop; disconnect = noop; takeRecords = () => []; }
  (globalThis as Record<string, unknown>).IntersectionObserver ??= Observer;
  (globalThis as Record<string, unknown>).ResizeObserver ??= Observer;
  window.scrollTo = noop as typeof window.scrollTo;
  Element.prototype.scrollIntoView = noop;
  HTMLCanvasElement.prototype.getContext = (() => null) as unknown as typeof HTMLCanvasElement.prototype.getContext;
  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
    HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute("open"); };
  }
});

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState(null, "", "/");
});
afterEach(() => cleanup());

const correctLabel = (prompt: string) => {
  const question = seedQuestions.find((item) => item.prompt === prompt)!;
  return question.options.find((option) => option.id === question.correctOption)!.label;
};

describe("F93 Quiz app (smoke)", () => {
  it("shows real question counts and remembers the player name", async () => {
    render(<App />);
    expect(await screen.findByText(/Démarrer une série de 5 questions/)).toBeTruthy();
    expect(screen.getAllByText("5 questions").length).toBeGreaterThan(0); // cardio has 5 built-in questions, not 18
    expect(screen.queryByText("18 questions")).toBeNull();
    const name = screen.getByLabelText("Identité du joueur") as HTMLInputElement;
    fireEvent.change(name, { target: { value: "Azur" } });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 350)); });
    expect(window.localStorage.getItem("f93-quiz-player-name")).toBe("Azur");
  });

  it("plays a series, records history and study data, and offers « Refaire mes erreurs »", async () => {
    window.localStorage.setItem("f93-quiz-settings", JSON.stringify({ shuffle: false, timer: "off", questionCount: 5 }));
    render(<App />);
    fireEvent.click(await screen.findByText(/Démarrer une série de 5 questions/));
    let previousPrompt = "";
    for (let index = 0; index < 5; index += 1) {
      const prompt = await waitFor(() => {
        const text = document.querySelector(".question-stage h1")?.textContent;
        if (!text || text === previousPrompt || document.querySelectorAll(".question-stage").length !== 1) throw new Error("waiting for the next question");
        return text;
      });
      previousPrompt = prompt;
      const grid = document.querySelector(".answer-grid") as HTMLElement;
      // Answer the first question wrong on purpose, the others right.
      const buttons = within(grid).getAllByRole("button").filter((button) => button.classList.contains("answer-shell"));
      const target = index === 0 ? buttons.find((button) => !button.textContent!.includes(correctLabel(prompt)))! : buttons.find((button) => button.textContent!.includes(correctLabel(prompt)))!;
      if (!target) throw new Error(`no target at ${index}: ${prompt} :: ${buttons.map((b) => b.getAttribute("aria-label")).join(" | ")}`);
      fireEvent.click(target);
      fireEvent.click(await screen.findByText(index === 4 ? "Voir le résultat" : "Question suivante"));
    }
    expect(await screen.findByText(/Refaire mes erreurs \(1\)/)).toBeTruthy();
    const history = JSON.parse(window.localStorage.getItem("f93-quiz-score-history")!);
    expect(history[0]).toMatchObject({ score: 4, total: 5, categoryId: "cardio", difficulty: "Easy", mode: "standard" });
    expect(Object.keys(JSON.parse(window.localStorage.getItem("f93-quiz-mistakes")!))).toHaveLength(1);
    expect(Object.values(JSON.parse(window.localStorage.getItem("f93-quiz-activity")!))).toEqual([5]);
  });

  it("keeps old stored history readable and shows the local leaderboard when offline", async () => {
    window.localStorage.setItem("f93-quiz-score-history", JSON.stringify([{ id: "legacy", playerName: "Ancien", categoryId: "cardio", score: 4, total: 5, durationSeconds: 70, createdAt: Date.now() }]));
    window.history.replaceState(null, "", "/classement");
    render(<App />);
    expect(await screen.findByText("Mode hors ligne")).toBeTruthy();
    expect(screen.getAllByText("Ancien").length).toBeGreaterThan(0);
  });

  it("serves the study and history pages, and a French 404 for unknown addresses", async () => {
    window.history.replaceState(null, "", "/reviser");
    const { unmount } = render(<App />);
    expect(await screen.findByRole("heading", { name: "Réviser" })).toBeTruthy();
    unmount();
    window.history.replaceState(null, "", "/historique");
    const second = render(<App />);
    expect(await screen.findByText("Statistiques")).toBeTruthy();
    second.unmount();
    window.history.replaceState(null, "", "/nulle-part");
    render(<App />);
    expect(await screen.findByText("Page introuvable")).toBeTruthy();
  });

  it("pauses the timer and counts down only while playing", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    window.localStorage.setItem("f93-quiz-settings", JSON.stringify({ shuffle: false, timer: 15, questionCount: 5 }));
    render(<App />);
    fireEvent.click(await screen.findByText(/Démarrer une série/));
    await screen.findByRole("timer");
    await act(async () => { vi.advanceTimersByTime(3000); });
    expect(screen.getByRole("timer").textContent).toContain("00:12");
    fireEvent.click(screen.getByLabelText("Mettre en pause (P)"));
    await act(async () => { vi.advanceTimersByTime(5000); });
    expect(screen.getByRole("timer").textContent).toContain("00:12");
    expect(screen.getByText("Série en pause")).toBeTruthy();
    vi.useRealTimers();
  });
});
