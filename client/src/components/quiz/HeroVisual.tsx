import { letterFor, type QuizQuestion } from "@shared/quiz";

/** Botanical line drawing (fern frond and a small cross) that sits behind the preview cards. */
function Frond() {
  const pinnae = Array.from({ length: 9 }, (_, index) => {
    const y = 40 + index * 26;
    const length = 20 + index * 4.4;
    return { y, length };
  });
  return (
    <svg className="hero-frond" viewBox="0 0 220 300" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M117 292 C 115 210, 115 120, 117 22" strokeWidth="1.5" />
      {pinnae.map(({ y, length }) => {
        const x = 116;
        return (
          <g key={y} strokeWidth="1.2">
            <path d={`M${x} ${y} C ${x - length * 0.4} ${y - 9}, ${x - length * 0.8} ${y - 15}, ${x - length} ${y - 14} C ${x - length * 0.75} ${y - 4}, ${x - length * 0.35} ${y + 3}, ${x} ${y}`} />
            <path d={`M${x} ${y + 10} C ${x + length * 0.4} ${y + 1}, ${x + length * 0.8} ${y - 5}, ${x + length} ${y - 4} C ${x + length * 0.75} ${y + 6}, ${x + length * 0.35} ${y + 13}, ${x} ${y + 10}`} />
          </g>
        );
      })}
      <path d="M40 34 V 58 M 28 46 H 52" strokeWidth="1.5" />
    </svg>
  );
}

/**
 * Hero visual in the clinical-botanical style: a slate panel holding flat paper cards that preview the quiz
 * (a real question from the bank with its choices, the clinical axes, the timer), with a drawn frond behind them. Purely decorative.
 */
export default function HeroVisual({ question, axes, timerLabel }: { question?: QuizQuestion; axes: string[]; timerLabel: string }) {
  const options = question?.options.slice(0, 4) ?? [];
  return (
    <div className="hero-stage" aria-hidden="true">
      <Frond />
      <div className="hero-preview">
        {question && (
          <div className="preview-card preview-question">
            <span className="preview-eyebrow">Question clinique</span>
            <p className="preview-prompt">{question.prompt}</p>
            <ol className="preview-options">
              {/* No answer is marked here, so the preview never gives away a question of the bank. */}
              {options.map((option, index) => (
                <li key={option.id}>
                  <b>{letterFor(index)}</b>
                  <span>{option.label}</span>
                </li>
              ))}
            </ol>
          </div>
        )}
        <div className="preview-side">
          <div className="preview-card preview-axes">
            <span className="preview-eyebrow">Axes cliniques</span>
            <ul>{axes.map((axis) => <li key={axis}>{axis}</li>)}</ul>
          </div>
          <div className="preview-card preview-timer">
            <svg viewBox="0 0 36 36">
              <circle cx="18" cy="18" r="15.5" className="preview-ring-track" />
              <circle cx="18" cy="18" r="15.5" className="preview-ring-fill" />
            </svg>
            <span><span className="preview-eyebrow">Chrono</span><strong>{timerLabel}</strong></span>
          </div>
        </div>
      </div>
    </div>
  );
}
