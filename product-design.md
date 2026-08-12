# F93 Quiz Product System

## Design Direction

F93 Quiz will use a **Midnight Prism** visual system: a near-black indigo canvas, translucent glass surfaces, and restrained cyan, violet, and fuchsia accents. Space Grotesk will establish a decisive, editorial voice for the interface, while Inter provides high-legibility support text. The product will favor progressive disclosure: selection is focused and calm, the quiz is immersive and time-aware, and results feel celebratory without obstructing review.

| Surface | Treatment | Purpose |
|---|---|---|
| Application canvas | Deep indigo radial gradients, muted dot grid, aurora glows | Depth without visual noise |
| Glass panels | `rgba(16, 18, 35, 0.68)` with blur, soft inner highlight, low-contrast border | Premium hierarchy and separation |
| Accent system | Cyan for momentum, violet for primary action, fuchsia for high-score celebration | State communication and visual identity |
| Motion | Spring card entrances, 160–280 ms interaction feedback, reduced-motion fallbacks | Clear, responsive feedback rather than decoration |

## Primary Journey

The user enters through a category selection view, chooses a subject topic and one of the exact difficulty labels **Easy**, **Medium**, or **Hard**, then starts a five-question session. Each prompt transitions through a keyed motion container; the timer counts down from 30 seconds; the progress indicator tracks completion. Selecting an answer reveals the card's reverse state with a deterministic explanation and moves forward only after the reveal is acknowledged.

After the final question, the results view counts the score upward, assigns a grade badge, and triggers confetti only at 80% or higher. The user can share a concise score summary with the platform share sheet or clipboard fallback. Leaderboard and history views subscribe to score changes and distinguish global standing from a locally identified player's own results.

## Data Model

| Entity | Responsibility |
|---|---|
| `categories` | Visual category metadata used by the selection experience |
| `questions` | Typed prompts, answer choices, correct option, explanation, difficulty, and topic |
| `quiz_sessions` | A started or completed session with its selected category, difficulty, and question count |
| `player_scores` | Persisted player name, score, duration, and completion timestamp; the source for personal history and live rankings |

The application will treat question grading as a local deterministic computation against the stored `correct_option` value. Supabase will persist completed sessions and scores, source categories/questions, and broadcast `player_scores` changes to the leaderboard.
