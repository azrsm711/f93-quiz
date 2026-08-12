# F93 Quiz Source Audit

The source repository at `azrsm711/f93-quiz` was cloned and checked using the original dependency lockfile. Its production bundle completes, but the source is not type-safe and its core multiple-choice flow cannot reliably assess answers.

| Area | Finding | User impact | Resolution in the rebuild |
|---|---|---|---|
| Type safety | `npm run lint` fails because `ImportMeta` lacks Vite environment typings for `import.meta.env`. | The project cannot pass its own type-check gate. | Move runtime data access behind typed server procedures and provide explicit environment validation. |
| API security and reliability | The browser constructs a Gemini client directly and depends on a client-side API key. | The quiz fails without a manually exposed key; the key is not protected and errors are only surfaced generically. | Remove the client-side AI dependency from the player flow and use persisted, validated question data. |
| QCM correctness | The answer evaluator tries to infer the right option from free-form AI text; when it cannot, it silently treats option `A` as correct. | Scores and feedback may be objectively wrong. | Store an explicit answer key for every question and grade deterministically. |
| QCM progression | Question parsing only accepts exact `A)` through `D)` lines; it cannot safely isolate the next question from feedback text. | A minor AI response-format variation breaks the QCM sequence or renders feedback as the next question. | Replace text parsing with typed question records and explicit session state. |
| Styling | Topic-card classes are dynamically interpolated, which Tailwind cannot statically discover. | Selected-state colors and hover styles can be absent from the production CSS. | Use explicit design tokens and mapped class names. |
| Product state | There is no persistence for categories, questions, sessions, scores, personal bests, or rankings. | Users cannot resume, compare results, or use a leaderboard. | Introduce Supabase-backed domain models, scores, and real-time leaderboard subscriptions. |
| Test coverage | The source contains no automated tests for grading, parsing, session state, or UI failure paths. | Regressions can reach users unnoticed. | Add Vitest coverage for scoring, grades, timer state, mappings, and resilience paths. |
| Performance | The production client emits a JavaScript chunk above the configured warning threshold. | Slower first load, particularly on mobile. | Ship a focused quiz UI with modular components and no client AI SDK. |

The original repository also uses a light visual theme and conversational flow. These are product limitations rather than implementation failures; they will be replaced by the requested premium dark, selection-first quiz experience.
