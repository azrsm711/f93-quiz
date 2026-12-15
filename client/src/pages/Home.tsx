import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { Activity, ArrowRight, Brain, Check, ChevronDown, ChevronLeft, Crown, Flame, History, Medal, Play, RotateCcw, Share2, Sparkles, Trophy, Users, X, Zap } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { createQuizSession, isSupabaseReady, loadLeaderboardScores, loadQuizCategories, loadQuizQuestions, preserveLocalOnFailure, saveQuizScore, subscribeToLeaderboard } from "@/lib/supabase";
import { seedCategories, seedQuestions } from "@/lib/quizSeed";
import CategoryCarousel, { iconFor } from "@/components/quiz/CategoryCarousel";
import Hero3D from "@/components/quiz/Hero3D";
import StepArt, { type StepArtKind } from "@/components/quiz/StepArt";
import Podium from "@/components/quiz/Podium";
import ScoreSparkline from "@/components/quiz/ScoreSparkline";
import { AnimatedCounter, Reveal, ScrollProgress } from "@/components/quiz/motion";
import { Magnetic, TiltCard } from "@/components/quiz/interactive";
import { deterministicSessionQuestions, formatDuration, gradeForScore, isHighScore, percentageFor, tickCountdown, type Difficulty, type QuizQuestion, type ScoreRecord } from "@shared/quiz";

type View = "setup" | "play" | "results" | "leaderboard" | "history";

const difficultyOptions: Array<{ value: Difficulty; caption: string }> = [
  { value: "Easy", caption: "Consolider les bases" },
  { value: "Medium", caption: "Mettre les repères en pratique" },
  { value: "Hard", caption: "Épreuve sous pression" },
];

const howItWorks: Array<{ title: string; text: string; art: StepArtKind }> = [
  { title: "Choisissez un axe", text: "Cardio, évaluation, respiratoire, neuro ou sécurité : ciblez la notion à consolider.", art: "target" },
  { title: "Répondez sous 30 s", text: "Cinq questions chronométrées, des cartes qui se retournent pour révéler l’explication.", art: "timer" },
  { title: "Mesurez vos progrès", text: "Votre score rejoint l’historique et le classement en direct.", art: "chart" },
];

const navItems: Array<{ view: View; label: string }> = [
  { view: "setup", label: "Jouer" },
  { view: "leaderboard", label: "Classement" },
  { view: "history", label: "Historique" },
];

const scrollToId = (id: string) => {
  if (typeof document === "undefined") return;
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  document.getElementById(id)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
};

const initialRecords = () => {
  if (typeof window === "undefined") return [];
  try {
    const stored = window.localStorage.getItem("f93-quiz-score-history");
    return stored ? JSON.parse(stored) as ScoreRecord[] : [];
  } catch {
    return [];
  }
};

export default function Home() {
  const previewMode = import.meta.env.DEV && typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("preview") : null;
  const previewQuestions = previewMode === "quiz" || previewMode === "results" ? deterministicSessionQuestions(seedQuestions, "cardio", "Easy", 5) : [];
  const initialView: View = previewMode === "quiz" ? "play" : previewMode === "results" ? "results" : previewMode === "leaderboard" ? "leaderboard" : previewMode === "history" ? "history" : "setup";
  const [view, setView] = useState<View>(initialView);
  const [playerName, setPlayerName] = useState("Joueur F93");
  const [categories, setCategories] = useState(seedCategories);
  const [questionBank, setQuestionBank] = useState(seedQuestions);
  const [selectedCategory, setSelectedCategory] = useState(seedCategories[0]);
  const [difficulty, setDifficulty] = useState<Difficulty>("Easy");
  const [sessionQuestions, setSessionQuestions] = useState<QuizQuestion[]>(previewQuestions);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [isRevealed, setIsRevealed] = useState(false);
  const [score, setScore] = useState(previewMode === "results" ? 4 : 0);
  const [secondsLeft, setSecondsLeft] = useState(30);
  const [elapsedSeconds, setElapsedSeconds] = useState(previewMode === "results" ? 72 : 0);
  const [records, setRecords] = useState<ScoreRecord[]>(initialRecords);
  const [answers, setAnswers] = useState<Array<{ questionId: string; selected: string }>>([]);
  const nextButton = useRef<HTMLButtonElement>(null);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [dataStatus, setDataStatus] = useState<"loading" | "ready" | "error">("loading");
  const startedAt = useRef(0);
  const reduceMotion = useReducedMotion();
  const { scrollY } = useScroll();
  const auroraOneY = useTransform(scrollY, [0, 1600], [0, reduceMotion ? 0 : 260]);
  const auroraTwoY = useTransform(scrollY, [0, 1600], [0, reduceMotion ? 0 : -220]);
  const gridY = useTransform(scrollY, [0, 1600], [0, reduceMotion ? 0 : 120]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const customRecords = records.filter((record) => !record.id.startsWith("seed-"));
      window.localStorage.setItem("f93-quiz-score-history", JSON.stringify(customRecords));
    }
  }, [records]);

  const playerNameRef = useRef(playerName);
  playerNameRef.current = playerName;
  const firstViewRender = useRef(true);
  useEffect(() => {
    if (firstViewRender.current) { firstViewRender.current = false; return; }
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  }, [view, reduceMotion]);

  const loadRemoteData = useCallback(async () => {
    setDataStatus("loading");
    try {
      const [loadedCategories, loadedQuestions, loadedScores] = await Promise.all([loadQuizCategories(), loadQuizQuestions(), loadLeaderboardScores()]);
      if (loadedCategories.length) {
        setCategories(loadedCategories);
        setSelectedCategory((current) => loadedCategories.find((category) => category.id === current.id) ?? loadedCategories[0]);
      }
      if (loadedQuestions.length) setQuestionBank(loadedQuestions);
      // Without a configured backend the local history is the only source: keep it instead of wiping it.
      if (isSupabaseReady) setRecords(loadedScores);
      setDataStatus("ready");
    } catch {
      setDataStatus("error");
    }
  }, []);

  useEffect(() => {
    void loadRemoteData();
    const unsubscribe = subscribeToLeaderboard(
      (record) => {
        setRecords((current) => current.some((item) => item.id === record.id) ? current : [record, ...current]);
        if (record.playerName !== playerNameRef.current) toast(`${record.playerName} vient de terminer une série`, { description: `${percentageFor(record.score, record.total)} % de précision · classement mis à jour`, duration: 3500 });
      },
      () => setDataStatus("error"),
    );
    return unsubscribe;
  }, [loadRemoteData]);

  const currentQuestion = sessionQuestions[questionIndex];
  const categoryForId = (categoryId: string) => categories.find((category) => category.id === categoryId) ?? seedCategories.find((category) => category.id === categoryId) ?? seedCategories[0];
  const currentCategory = categoryForId(selectedCategory.id);
  const resultPercentage = percentageFor(score, sessionQuestions.length || 5);
  const grade = gradeForScore(score, sessionQuestions.length || 5);
  const personalBest = useMemo(
    () => records.filter((record) => record.playerName === playerName).sort((a, b) => percentageFor(b.score, b.total) - percentageFor(a.score, a.total))[0],
    [playerName, records],
  );
  const myRecords = useMemo(() => records.filter((record) => record.playerName === playerName), [playerName, records]);
  const trendValues = useMemo(() => [...myRecords].sort((a, b) => a.createdAt - b.createdAt).slice(-10).map((record) => percentageFor(record.score, record.total)), [myRecords]);
  const averageAccuracy = myRecords.length ? Math.round(myRecords.reduce((sum, record) => sum + percentageFor(record.score, record.total), 0) / myRecords.length) : 0;
  const rankedRecords = useMemo(
    () => [...records].sort((a, b) => percentageFor(b.score, b.total) - percentageFor(a.score, a.total) || a.durationSeconds - b.durationSeconds),
    [records],
  );

  useEffect(() => {
    if (view !== "play" || isRevealed || !currentQuestion) return;
    const interval = window.setInterval(() => {
      setSecondsLeft((current) => {
        const tick = tickCountdown(current);
        if (tick.expired) {
          window.clearInterval(interval);
          setSelectedOption("");
          setIsRevealed(true);
          return tick.remaining;
        }
        return tick.remaining;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [view, isRevealed, currentQuestion?.id]);

  // Record each revealed answer once (also covers timeouts) for the streak and the results review.
  useEffect(() => {
    if (view !== "play" || !isRevealed || !currentQuestion) return;
    const questionId = currentQuestion.id;
    const selected = selectedOption ?? "";
    setAnswers((current) => current.some((item) => item.questionId === questionId) ? current : [...current, { questionId, selected }]);
    const focusTimer = window.setTimeout(() => nextButton.current?.focus({ preventScroll: true }), 120);
    return () => window.clearTimeout(focusTimer);
  }, [view, isRevealed, currentQuestion, selectedOption]);

  const streak = useMemo(() => {
    let count = 0;
    for (let index = answers.length - 1; index >= 0; index -= 1) {
      const question = sessionQuestions.find((item) => item.id === answers[index].questionId);
      if (!question || answers[index].selected !== question.correctOption) break;
      count += 1;
    }
    return count;
  }, [answers, sessionQuestions]);

  // Keyboard shortcuts while playing: A–D or 1–4 to answer, Entrée / → to continue.
  const keyActions = useRef({ choose: (_id: string) => {}, next: () => {} });
  useEffect(() => {
    if (view !== "play") return;
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      const question = sessionQuestions[questionIndex];
      if (!question) return;
      const key = event.key.toLowerCase();
      if (!isRevealed) {
        const byLetter = question.options.find((option) => option.id.toLowerCase() === key);
        const byNumber = /^[1-9]$/.test(key) ? question.options[Number(key) - 1] : undefined;
        const option = byLetter ?? byNumber;
        if (option) { event.preventDefault(); keyActions.current.choose(option.id); }
      } else if ((key === "enter" && target?.tagName !== "BUTTON") || key === "arrowright") {
        event.preventDefault();
        keyActions.current.next();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [view, isRevealed, questionIndex, sessionQuestions]);

  useEffect(() => {
    if (view === "results" && isHighScore(score, sessionQuestions.length || 5)) {
      const timer = window.setTimeout(() => {
        void import("canvas-confetti").then(({ default: confetti }) => confetti({ particleCount: 150, spread: 74, startVelocity: 38, origin: { y: 0.58 }, colors: ["#33e6ff", "#9c7cff", "#ff54ca", "#f8fbff"], disableForReducedMotion: true })).catch(() => undefined);
      }, 420);
      return () => window.clearTimeout(timer);
    }
  }, [view, score, sessionQuestions.length]);

  const beginQuiz = async () => {
    if (isStarting) return;
    setIsStarting(true);
    const nextQuestions = deterministicSessionQuestions(questionBank, selectedCategory.id, difficulty, 5);
    const normalizedPlayerName = playerName.trim() || "Joueur F93";
    let nextSessionId: string | null = null;
    try {
      nextSessionId = await createQuizSession({ playerName: normalizedPlayerName, categoryId: selectedCategory.id, difficulty, questionCount: nextQuestions.length });
    } catch {
      // A transient data error never blocks a focused study session.
    }
    setSessionQuestions(nextQuestions);
    setAnswers([]);
    setQuestionIndex(0);
    setSelectedOption(null);
    setIsRevealed(false);
    setScore(0);
    setSecondsLeft(30);
    setElapsedSeconds(0);
    setActiveSessionId(nextSessionId);
    startedAt.current = Date.now();
    setView("play");
    setIsStarting(false);
  };

  const chooseAnswer = (optionId: string) => {
    if (!currentQuestion || isRevealed) return;
    setSelectedOption(optionId);
    setIsRevealed(true);
    if (optionId === currentQuestion.correctOption) setScore((current) => current + 1);
  };

  const finishQuiz = async () => {
    const durationSeconds = Math.max(1, Math.round((Date.now() - startedAt.current) / 1000));
    setElapsedSeconds(durationSeconds);
    const completed = questionIndex + 1;
    const finalScore = score + (selectedOption === currentQuestion?.correctOption ? 0 : 0);
    const record: ScoreRecord = {
      id: typeof crypto !== "undefined" ? crypto.randomUUID() : `${Date.now()}`,
      playerName: playerName.trim() || "Joueur F93",
      categoryId: selectedCategory.id,
      score: finalScore,
      total: completed,
      durationSeconds,
      createdAt: Date.now(),
    };
    setRecords((current) => [record, ...current]);
    setView("results");
    if (activeSessionId) {
      const persisted = await preserveLocalOnFailure(() => saveQuizScore({ sessionId: activeSessionId, playerName: record.playerName, categoryId: record.categoryId, difficulty, score: record.score, total: record.total, durationSeconds }), null);
      if (persisted.persisted && persisted.value) setRecords((current) => current.some((item) => item.id === persisted.value!.id) ? current.filter((item) => item.id !== record.id) : current.map((item) => item.id === record.id ? persisted.value! : item));
    }
  };

  const advanceQuestion = () => {
    if (questionIndex >= sessionQuestions.length - 1) {
      void finishQuiz();
      return;
    }
    setQuestionIndex((current) => current + 1);
    setSelectedOption(null);
    setIsRevealed(false);
    setSecondsLeft(30);
  };

  keyActions.current = { choose: chooseAnswer, next: advanceQuestion };

  const shareScore = async () => {
    const text = `J’ai obtenu ${score}/${sessionQuestions.length} (${resultPercentage} %) en ${currentCategory.name} sur F93 Quiz.`;
    try {
      if (navigator.share) await navigator.share({ title: "Résultat F93 Quiz", text });
      else {
        await navigator.clipboard.writeText(text);
        toast.success("Résultat copié dans le presse-papiers.");
      }
    } catch {
      // Deliberately silent: a cancelled native share sheet is not an application error.
    }
  };

  const resetToSetup = () => {
    setView("setup");
    setSessionQuestions([]);
    setAnswers([]);
    setQuestionIndex(0);
    setSelectedOption(null);
    setIsRevealed(false);
  };

  return (
    <main className="quiz-app-shell">
      <ScrollProgress />
      <motion.div className="aurora aurora-one" style={{ y: auroraOneY }} />
      <motion.div className="aurora aurora-two" style={{ y: auroraTwoY }} />
      <motion.div className="dot-matrix" style={{ y: gridY }} />
      <header className="site-header glass-panel">
        <button className="brand-mark" onClick={resetToSetup} aria-label="Retour à l’accueil F93 Quiz">
          <span className="brand-orb"><Sparkles size={17} /></span>
          <span><strong>F93</strong><em>Quiz</em></span>
        </button>
        <nav aria-label="Navigation principale">
          {navItems.map((item) => {
            const active = view === item.view || (item.view === "setup" && (view === "play" || view === "results"));
            return <button key={item.view} className={active ? "nav-active" : ""} aria-current={active ? "page" : undefined} onClick={() => setView(item.view)}>{active && <motion.span layoutId="nav-pill" className="nav-pill" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}<span>{item.label}</span></button>;
          })}
        </nav>
        <div className="header-status"><span className="status-dot" />Mode étude en direct</div>
      </header>

      <AnimatePresence mode="wait">
        {view === "setup" && (
          <motion.section key="setup" className="setup-flow" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={{ duration: 0.38 }}>
            <section className="hero-band" aria-labelledby="hero-title">
              <div className="hero-floor" aria-hidden="true" />
              <div className="hero-copy">
                <p className="eyebrow"><Zap size={14} /> Révision clinique ciblée</p>
                <h1 id="hero-title">Affûtez votre jugement.<br /><span>Maîtrisez la prochaine question.</span></h1>
                <p className="hero-summary">Une expérience de quiz précise pour réviser avec calme et efficacité. Choisissez une catégorie, réglez le niveau, puis lancez une série ciblée de cinq questions.</p>
                <div className="hero-actions">
                  <Magnetic><button className="launch-button hero-cta" onClick={() => scrollToId("configurer")}>Configurer ma série <ArrowRight size={18} /></button></Magnetic>
                  <button className="secondary-button hero-secondary" onClick={() => setView("leaderboard")}><Trophy size={16} />Voir le classement</button>
                </div>
                <div className="hero-metrics">
                  <span><strong><AnimatedCounter value={30} suffix=" s" /></strong> par question</span><i />
                  <span><strong><AnimatedCounter value={5} /></strong> questions par série</span><i />
                  <span><strong>Direct</strong> classement actualisé</span>
                </div>
              </div>
              <Hero3D />
              <button className="scroll-cue" onClick={() => scrollToId("categories")} aria-label="Défiler vers les catégories"><span /></button>
            </section>

            <Reveal as="section" className="carousel-band" id="categories">
              <div className="section-heading"><div><p className="eyebrow">Sélection de catégorie</p><h2>Choisissez un axe clinique</h2></div><p>Chaque catégorie ouvre un parcours d’étude ciblé. Glissez, utilisez les flèches ou le clavier.</p></div>
              <CategoryCarousel categories={categories} selectedId={selectedCategory.id} onSelect={setSelectedCategory} />
            </Reveal>

            <section className="console-band" id="configurer" aria-label="Préparer la série">
              <Reveal className="console-reveal">
                <TiltCard className="launch-console glass-panel" max={3}>
                <div className="console-head"><div><span className="console-kicker">Nouvelle session ciblée</span><h2>Préparez votre série</h2></div><span className="pulse-chip">Prêt</span></div>
                <label className="field-label" htmlFor="player-name">Identité du joueur</label>
                <input id="player-name" className="player-input" value={playerName} onChange={(event) => setPlayerName(event.target.value)} maxLength={30} placeholder="Votre nom" />
                <div className="topic-preview">
                  <span className={`topic-icon ${currentCategory.accent}`}>{(() => { const Icon = iconFor(currentCategory.icon); return <Icon size={20} />; })()}</span>
                  <div><span>Sujet sélectionné</span><strong>{currentCategory.topic}</strong></div>
                  <span className="question-count">{currentCategory.questionCount} questions</span>
                </div>
                <label className="field-label">Réglage du niveau</label>
                <div className="difficulty-picker" role="radiogroup" aria-label="Niveau de difficulté">
                  {difficultyOptions.map((option) => <button key={option.value} role="radio" aria-checked={difficulty === option.value} className={difficulty === option.value ? "difficulty-selected" : ""} onClick={() => setDifficulty(option.value)}><strong>{option.value}</strong><small>{option.caption}</small></button>)}
                </div>
                <button className="launch-button" onClick={() => void beginQuiz()} disabled={isStarting}>{isStarting ? "Préparation de votre série…" : "Démarrer une série de 5 questions"} <ArrowRight size={18} /></button>
                </TiltCard>
              </Reveal>
              <div className="steps-panel">
                <p className="eyebrow">Comment ça marche</p>
                <h2>Trois gestes, une révision nette.</h2>
                <ol className="steps-list">
                  {howItWorks.map((step, index) => <Reveal as="li" key={step.title} delay={index * 0.08}><TiltCard className="step-card" max={5}><span className="step-index">0{index + 1}</span><StepArt kind={step.art} /><div><strong>{step.title}</strong><p>{step.text}</p></div></TiltCard></Reveal>)}
                </ol>
              </div>
            </section>

            <Reveal as="section" className="stats-band glass-panel" aria-label="F93 Quiz en chiffres">
              <div><strong><AnimatedCounter value={categories.length} /></strong><span>axes cliniques</span></div>
              <div><strong><AnimatedCounter value={questionBank.length} /></strong><span>questions disponibles</span></div>
              <div><strong><AnimatedCounter value={records.length} /></strong><span>séries enregistrées</span></div>
              <div><strong><AnimatedCounter value={personalBest ? percentageFor(personalBest.score, personalBest.total) : 0} suffix=" %" /></strong><span>votre meilleur score</span></div>
            </Reveal>
          </motion.section>
        )}

        {view === "play" && currentQuestion && (
          <motion.section key="play" className="play-layout" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="quiz-topline">
              <button onClick={resetToSetup} className="back-link"><ChevronLeft size={17} />Quitter la série</button>
              <div className="session-meta"><span>{selectedCategory.name}</span><i /> <span>{difficulty}</span>{streak >= 2 && <motion.span key={streak} className="streak-chip" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}><Flame size={13} />{streak} d’affilée</motion.span>}</div>
              <div className={`timer ${secondsLeft <= 8 ? "timer-urgent" : ""}`} role="timer" aria-label={`Temps restant : ${secondsLeft} secondes`}>
                <svg className="timer-ring" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15.5" className="timer-ring-track" /><circle cx="18" cy="18" r="15.5" className="timer-ring-fill" style={{ strokeDashoffset: `${(1 - secondsLeft / 30) * 97.4}` }} /></svg>
                00:{secondsLeft.toString().padStart(2, "0")}
              </div>
            </div>
            <div className="progress-wrap" aria-label={`Question ${questionIndex + 1} sur ${sessionQuestions.length}`}><div className="progress-label"><span>Question {questionIndex + 1} <em>/ {sessionQuestions.length}</em></span><strong>{Math.round(((questionIndex + 1) / sessionQuestions.length) * 100)}%</strong></div><div className="progress-track"><motion.div className="progress-fill" animate={{ width: `${((questionIndex + 1) / sessionQuestions.length) * 100}%` }} /></div><div className="progress-steps" aria-hidden="true">{sessionQuestions.map((question, index) => { const answer = answers.find((item) => item.questionId === question.id); return <span key={question.id} className={answer ? (answer.selected === question.correctOption ? "step-ok" : "step-miss") : index === questionIndex ? "step-now" : ""} />; })}</div></div>
            <AnimatePresence mode="wait">
              <motion.div key={currentQuestion.id} className="question-stage" initial={{ opacity: 0, x: 34, rotateY: 4 }} animate={{ opacity: 1, x: 0, rotateY: 0 }} exit={{ opacity: 0, x: -30, rotateY: -4 }} transition={{ type: "spring", stiffness: 260, damping: 28 }}>
                <div className="question-label"><span>Question clinique</span><div><span className="signal-dot" /> en cours</div></div>
                <h1>{currentQuestion.prompt}</h1>
                <div className="answer-grid">
                  {currentQuestion.options.map((option, index) => {
                    const selected = selectedOption === option.id;
                    const correct = option.id === currentQuestion.correctOption;
                    const tone = isRevealed ? (correct ? "answer-correct" : selected ? "answer-incorrect" : "answer-muted") : "";
                    return <motion.button key={option.id} className={`answer-shell ${tone} ${isRevealed ? "answer-revealed" : ""}`} onClick={() => chooseAnswer(option.id)} disabled={isRevealed} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 + index * 0.06 }} whileHover={isRevealed ? undefined : { y: -4 }} whileTap={isRevealed ? undefined : { scale: 0.98 }}>
                      <span className="answer-flipper"><span className="answer-face answer-front" aria-hidden={isRevealed}><b>{option.id.toUpperCase()}</b><span>{option.label}</span><span className="answer-select">Choisir <kbd>{option.id.toUpperCase()}</kbd><ArrowRight size={15} /></span></span><span className="answer-face answer-back" aria-hidden={!isRevealed}><b>{correct ? <Check size={18} /> : selected ? <X size={18} /> : "·"}</b><span>{correct ? "Bonne réponse" : selected ? "Pas cette fois" : "Revoir"}</span><small>{correct ? currentQuestion.explanation : option.label}</small></span></span>
                    </motion.button>;
                  })}
                </div>
                <p className="keyboard-hint">Astuce : touches <kbd>A</kbd>–<kbd>D</kbd> pour répondre, <kbd>Entrée</kbd> pour continuer.</p>
              </motion.div>
            </AnimatePresence>
            <div className="sr-only" role="status" aria-live="polite">{isRevealed ? (selectedOption === currentQuestion.correctOption ? "Bonne réponse." : selectedOption ? "Réponse incorrecte." : "Temps écoulé.") : ""}</div>
            <AnimatePresence>{isRevealed && <motion.div className={`reveal-panel ${selectedOption === currentQuestion.correctOption ? "reveal-success" : "reveal-retry"}`} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}><div><span>{selectedOption === currentQuestion.correctOption ? <Check size={18} /> : <Brain size={18} />}</span><p><strong>{selectedOption === currentQuestion.correctOption ? "Compris." : selectedOption ? "Transformez l’erreur en repère." : "Temps écoulé."}</strong><small>{currentQuestion.explanation}</small></p></div><button ref={nextButton} onClick={advanceQuestion}>{questionIndex === sessionQuestions.length - 1 ? "Voir le résultat" : "Question suivante"}<ArrowRight size={17} /></button></motion.div>}</AnimatePresence>
          </motion.section>
        )}

        {view === "results" && (
          <motion.section key="results" className="results-layout" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
            <div className="result-orbit orbit-one" /><div className="result-orbit orbit-two" />
            <div className="result-card glass-panel">
              <p className="eyebrow"><Trophy size={14} /> Série terminée</p>
              <div className="medal-scene" aria-hidden="true">
                <div className="medal-sway">
                <motion.div className={`medal-coin ${grade.tone}`} initial={reduceMotion ? false : { rotateY: -540, scale: 0.4, opacity: 0 }} animate={{ rotateY: 0, scale: 1, opacity: 1 }} transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}>
                  <span className="medal-face medal-front"><Crown size={27} /><span>{grade.label}</span></span>
                  <span className="medal-face medal-back"><strong>{resultPercentage}%</strong></span>
                  <span className="medal-rim" />
                </motion.div>
                </div>
              </div>
              <p className="sr-only">Mention : {grade.label}</p>
              <h1><AnimatedCounter value={score} duration={0.9} /><em> / {sessionQuestions.length}</em></h1>
              <p className="result-message">{grade.message}</p>
              <div className="result-stats"><span><strong><AnimatedCounter value={resultPercentage} suffix="%" /></strong>précision</span><span><strong>{formatDuration(elapsedSeconds)}</strong>temps de concentration</span><span><strong>{personalBest ? `${percentageFor(personalBest.score, personalBest.total)}%` : "—"}</strong>meilleur score</span></div>
              {isHighScore(score, sessionQuestions.length) && <div className="high-score-banner"><Sparkles size={17} /><span>Nouveau meilleur score détecté. Votre résultat rejoint le classement en direct.</span></div>}
              <div className="result-actions"><button className="secondary-button" onClick={shareScore}><Share2 size={17} />Partager le score</button><Magnetic className="magnetic-fill"><button className="primary-button" onClick={() => void beginQuiz()}><RotateCcw size={17} />Rejouer</button></Magnetic></div>
              {answers.length > 0 && (
                <div className="answer-review">
                  <p className="mini-label">Revoir la série</p>
                  {sessionQuestions.map((question, index) => {
                    const answer = answers.find((item) => item.questionId === question.id);
                    const isCorrect = answer?.selected === question.correctOption;
                    const chosen = question.options.find((option) => option.id === answer?.selected);
                    const right = question.options.find((option) => option.id === question.correctOption);
                    return (
                      <details key={question.id} className={`review-item ${isCorrect ? "review-ok" : "review-miss"}`}>
                        <summary><span className="review-icon">{isCorrect ? <Check size={14} /> : <X size={14} />}</span><span className="review-q"><em>Q{index + 1}</em>{question.prompt}</span><ChevronDown className="review-chevron" size={16} /></summary>
                        <div className="review-body">
                          <p><span>Votre réponse</span>{chosen ? chosen.label : "Sans réponse (temps écoulé)"}</p>
                          {!isCorrect && <p><span>Bonne réponse</span>{right?.label}</p>}
                          <p className="review-why">{question.explanation}</p>
                        </div>
                      </details>
                    );
                  })}
                </div>
              )}
              <button className="text-button" onClick={() => setView("leaderboard")}>Voir le classement <ArrowRight size={15} /></button>
            </div>
          </motion.section>
        )}

        {view === "leaderboard" && (
          <motion.section key="leaderboard" className="data-layout" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <div className="data-heading">
              <div><p className="eyebrow"><Users size={14} /> Classement en direct</p><h1>Classement</h1><p>Les sessions les plus rapides et les plus précises apparaissent en premier. Les nouveaux scores s’affichent en direct.</p></div>
              <div className="live-indicator"><span className="status-dot" />{dataStatus === "error" ? "Reconnexion requise" : dataStatus === "loading" ? "Connexion" : "Synchronisé"}</div>
            </div>
            {dataStatus === "ready" && rankedRecords.length > 0 && <Podium records={rankedRecords.slice(0, 3)} categoryName={(id) => categoryForId(id).name} />}
            <div className="leaderboard-panel glass-panel">
              {dataStatus === "loading" ? <div className="empty-state"><Activity className="loading-glyph" size={26} /><strong>Synchronisation des derniers scores…</strong><span>Chargement des résultats actuels.</span></div>
                : dataStatus === "error" ? <div className="empty-state"><X size={26} /><strong>Le classement est temporairement indisponible.</strong><span>Votre historique local reste disponible. Réessayez de vous reconnecter pour actualiser le classement.</span><button className="secondary-button" onClick={() => void loadRemoteData()}>Réessayer la connexion</button></div>
                : rankedRecords.length === 0 ? <div className="empty-state"><Trophy size={26} /><strong>Le classement attend son premier score.</strong><span>Terminez une série ciblée pour établir la première place.</span></div>
                : <ol className="leader-list" aria-label="Huit meilleurs scores">{rankedRecords.slice(0, 8).map((record, index) => {
                  const category = categoryForId(record.categoryId);
                  const percent = percentageFor(record.score, record.total);
                  return <motion.li className={`leader-row ${record.playerName === playerName ? "leader-self" : ""}`} key={record.id} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: index * 0.05 }}>
                    <span className="rank" aria-label={`Rang ${index + 1}`}>{index < 3 ? <Medal size={18} /> : `0${index + 1}`}</span>
                    <span className={`row-topic ${category.accent}`}>{category.name}</span>
                    <span className="row-name">{record.playerName}{record.playerName === playerName && <em className="you-tag">vous</em>}</span>
                    <span className="row-score"><strong>{percent}%</strong><small>{record.score}/{record.total} · {formatDuration(record.durationSeconds)}</small><span className="row-meter" aria-hidden="true"><motion.i initial={{ width: 0 }} animate={{ width: `${percent}%` }} transition={{ delay: 0.2 + index * 0.05, duration: 0.7 }} /></span></span>
                  </motion.li>;
                })}</ol>}
            </div>
          </motion.section>
        )}

        {view === "history" && (
          <motion.section key="history" className="data-layout" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <div className="data-heading">
              <div><p className="eyebrow"><History size={14} /> Progression personnelle</p><h1>Votre historique de scores</h1><p>Chaque série terminée est conservée pour rendre vos progrès visibles.</p></div>
              <button className="primary-button compact" onClick={() => setView("setup")}><Play size={16} />Démarrer une série</button>
            </div>
            <div className="history-grid">
              <div className="history-aside">
                <div className="personal-best glass-panel">
                  <span className="mini-label">Meilleur score</span>
                  <strong>{personalBest ? <AnimatedCounter value={percentageFor(personalBest.score, personalBest.total)} suffix="%" /> : "—"}</strong>
                  <p>{personalBest ? `${categoryForId(personalBest.categoryId).name} · ${formatDuration(personalBest.durationSeconds)}` : "Terminez une série pour établir votre référence."}</p>
                </div>
                {myRecords.length > 0 && (
                  <div className="trend-card glass-panel">
                    <div className="trend-head"><span className="mini-label">Tendance récente</span><span className="trend-delta">{myRecords.length} série{myRecords.length > 1 ? "s" : ""} · moyenne <AnimatedCounter value={averageAccuracy} suffix=" %" /></span></div>
                    <ScoreSparkline values={trendValues} label={`Précision des ${trendValues.length} dernières séries : ${trendValues.join(" %, ")} %`} />
                  </div>
                )}
              </div>
              <div className="history-panel glass-panel">
                {dataStatus === "loading" ? <div className="empty-state"><Activity className="loading-glyph" size={26} /><strong>Chargement de votre historique…</strong><span>Récupération des séries terminées.</span></div>
                  : dataStatus === "error" ? <div className="empty-state"><X size={26} /><strong>L’historique des scores n’a pas pu être actualisé.</strong><span>Réessayez de vous reconnecter pour récupérer les dernières sessions enregistrées.</span><button className="secondary-button" onClick={() => void loadRemoteData()}>Réessayer la connexion</button></div>
                  : myRecords.length === 0 ? <div className="empty-state"><Activity size={26} /><strong>Votre premier résultat apparaîtra ici.</strong><span>Choisissez une catégorie et démarrez une série ciblée.</span></div>
                  : myRecords.map((record, index) => <motion.div className="history-row" key={record.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(index, 8) * 0.04 }}><span className={`row-topic ${categoryForId(record.categoryId).accent}`}>{categoryForId(record.categoryId).name}</span><div><strong>{percentageFor(record.score, record.total)}% de précision</strong><small>{new Date(record.createdAt).toLocaleDateString("fr-FR", { month: "short", day: "numeric" })} · {formatDuration(record.durationSeconds)}</small></div><span className={`history-grade grade-${gradeForScore(record.score, record.total).tone}`}>{gradeForScore(record.score, record.total).label}</span></motion.div>)}
              </div>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
      <footer className="site-footer"><span><strong>F93</strong> Quiz · révision clinique ciblée</span><span>Illustrations et scène 3D originales, conçues pour F93 Quiz.</span></footer>
    </main>
  );
}
