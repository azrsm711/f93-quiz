import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { Activity, ArrowRight, Bookmark, BookmarkCheck, Brain, CalendarDays, Check, ChevronDown, ChevronLeft, ClipboardList, Crown, Download, Flag, Flame, GraduationCap, History, Image as ImageIcon, Keyboard, Layers, Medal, Pause, Play, Printer, RotateCcw, Settings, Share2, Sparkles, Target, Trash2, Trophy, Upload, Users, Volume2, WifiOff, X, Zap } from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type TouchEvent } from "react";
import { toast } from "sonner";
import { useLocation } from "wouter";
import { createQuizSession, isSupabaseReady, loadLeaderboardScores, loadQuizCategories, loadQuizQuestions, preserveLocalOnFailure, saveQuizScore, subscribeToLeaderboard } from "@/lib/supabase";
import { seedCategories, seedQuestions } from "@/lib/quizSeed";
import { iconFor } from "@/components/quiz/categoryIcons";
import StepArt, { type StepArtKind } from "@/components/quiz/StepArt";
import Podium from "@/components/quiz/Podium";
import ScoreSparkline from "@/components/quiz/ScoreSparkline";
import { AnimatedCounter, Reveal, ScrollProgress } from "@/components/quiz/motion";
import { Magnetic, TiltCard } from "@/components/quiz/interactive";
import Modal from "@/components/quiz/Modal";
import SettingsDialog from "@/components/quiz/SettingsDialog";
import ShortcutsDialog from "@/components/quiz/ShortcutsDialog";
import ReportDialog from "@/components/quiz/ReportDialog";
import Flashcards from "@/components/quiz/Flashcards";
import StatsPanel from "@/components/quiz/StatsPanel";
import ImportPack from "@/components/quiz/ImportPack";
import {
  ALL_CATEGORIES, breakdownByCategory, buildSession, dailyChallenge, DIFFICULTIES, examSession, fiftyFifty, formatDuration, gradeForScore, hashString, isHighScore, letterFor, localDateKey,
  percentageFor, questionCountLabel, scoreAnswers, sessionFromIds, tickCountdown,
  type AnswerRecord, type Confidence, type Difficulty, type QuizCategory, type QuizMode, type QuizQuestion, type ScoreRecord,
} from "@shared/quiz";
import { applyTextScale, loadSettings, saveSettings, timerSeconds, type QuestionCountSetting, type QuizSettings, type TimerSetting } from "@/lib/settings";
import { checkPlayerName, cleanPlayerName, DEFAULT_PLAYER_NAME, loadPlayerName, savePlayerName } from "@/lib/playerName";
import { buildExport, downloadText, filterRecords, historyToCsv, isPersonalBest, bestFor, loadHistory, mergeHistory, NO_CATEGORY_FILTER, parseImport, rankRecords, saveHistory, type LeaderboardFilter } from "@/lib/history";
import { applyAnswer, boxCounts, clearStudy, CONFIDENCE_LABELS, currentStreak, dueCards, leitnerReview, loadStudy, longestStreak, mergeStudy, mistakeIds, sanitizeStudy, saveStudy, todayCount, LEITNER_INTERVAL_DAYS, type StudyState } from "@/lib/localStudy";
import { earnedAchievements, loadSeenAchievements, newlyEarned, saveSeenAchievements, ACHIEVEMENTS_KEY } from "@/lib/achievements";
import { loadImportedPacks, loadQuestionCache, mergeBank, saveImportedPacks, saveQuestionCache, type ImportedPack } from "@/lib/questionBank";
import { questionSpeechText, speak, speechSupported, stopSpeaking } from "@/lib/speech";
import { feedback } from "@/lib/sounds";
import { canvasToBlob, drawShareCard, shareText } from "@/lib/shareCard";
import { readString } from "@/lib/storage";
import { ROUTES, viewForPath, type RouteView } from "@/lib/routes";

// The 3D hero and the category carousel are loaded after the quiz shell, so the page is usable sooner on phones.
const Hero3D = lazy(() => import("@/components/quiz/Hero3D"));
const CategoryCarousel = lazy(() => import("@/components/quiz/CategoryCarousel"));

type Stage = "setup" | "play" | "results";
type View = "setup" | "play" | "results" | "leaderboard" | "history" | "study";

type Session = {
  mode: QuizMode;
  categoryId: string;
  difficulty: Difficulty;
  seed: number;
  questions: QuizQuestion[];
  /** Seconds per question, or null without timer. */
  perQuestion: number | null;
  /** Exam simulation: one total timer and no feedback until the end. */
  examSeconds: number | null;
};

const difficultyOptions: Array<{ value: Difficulty; caption: string }> = [
  { value: "Easy", caption: "Consolider les bases" },
  { value: "Medium", caption: "Mettre les repères en pratique" },
  { value: "Hard", caption: "Épreuve sous pression" },
];

const countOptions: Array<{ value: QuestionCountSetting; label: string }> = [
  { value: 5, label: "5" },
  { value: 10, label: "10" },
  { value: "all", label: "Toutes" },
];

const timerOptions: Array<{ value: TimerSetting; label: string }> = [
  { value: 15, label: "15 s" },
  { value: 30, label: "30 s" },
  { value: 60, label: "60 s" },
  { value: "off", label: "Sans" },
];

const howItWorks: Array<{ title: string; text: string; art: StepArtKind }> = [
  { title: "Choisissez un axe", text: "Cardio, évaluation, respiratoire, neuro, sécurité, ou toutes les catégories mélangées.", art: "target" },
  { title: "Répondez à votre rythme", text: "Chronomètre de 15, 30 ou 60 s, ou sans chrono pour étudier. Les cartes se retournent pour révéler l’explication.", art: "timer" },
  { title: "Mesurez vos progrès", text: "Statistiques par catégorie, erreurs à revoir et révision espacée, gardées sur cet appareil.", art: "chart" },
];

const navItems: Array<{ view: RouteView; label: string }> = [
  { view: "setup", label: "Jouer" },
  { view: "study", label: "Réviser" },
  { view: "leaderboard", label: "Classement" },
  { view: "history", label: "Historique" },
];

const MODE_LABELS: Record<QuizMode, string> = {
  standard: "Série ciblée",
  mixed: "Toutes les catégories",
  daily: "Défi du jour",
  exam: "Examen blanc",
  retry: "Refaire mes erreurs",
  mistakes: "Mes erreurs",
  bookmarks: "À revoir",
  leitner: "Révision espacée",
};

const MIXED_CATEGORY: QuizCategory = { id: ALL_CATEGORIES, name: "Toutes", topic: "Toutes les catégories", description: "Tous les axes mélangés, comme à l’examen.", icon: "layers", accent: "violet", questionCount: 0 };

const scrollToId = (id: string) => {
  if (typeof document === "undefined") return;
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  document.getElementById(id)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
};

const newSeed = () => (typeof crypto !== "undefined" && "getRandomValues" in crypto ? crypto.getRandomValues(new Uint32Array(1))[0] : Math.floor(Math.random() * 2 ** 32));
const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

const isOnline = () => typeof navigator === "undefined" || navigator.onLine !== false;

export default function Home() {
  const [location, navigate] = useLocation();
  const routeView = viewForPath(location) ?? "setup";
  const previewMode = import.meta.env.DEV && typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("preview") : null;

  // ----- Device data (localStorage, all with safe defaults) -----
  const [settings, setSettings] = useState<QuizSettings>(loadSettings);
  const [playerName, setPlayerName] = useState(loadPlayerName);
  const [history, setHistory] = useState<ScoreRecord[]>(loadHistory);
  const [study, setStudy] = useState<StudyState>(loadStudy);
  const [packs, setPacks] = useState<ImportedPack[]>(loadImportedPacks);

  // ----- Question bank: Supabase (cached for offline) or the built-in questions, plus imported packs -----
  const [baseBank, setBaseBank] = useState<{ categories: QuizCategory[]; questions: QuizQuestion[]; source: "seed" | "cache" | "remote" }>(() => {
    const cache = loadQuestionCache();
    return cache ? { categories: cache.categories.length ? cache.categories : seedCategories, questions: cache.questions, source: "cache" as const } : { categories: seedCategories, questions: seedQuestions, source: "seed" as const };
  });
  const bank = useMemo(() => mergeBank(baseBank.categories, baseBank.questions, packs), [baseBank, packs]);
  const categories = bank.categories;
  const questionBank = bank.questions;
  const carouselCategories = useMemo(() => [...categories, { ...MIXED_CATEGORY, questionCount: questionBank.length }], [categories, questionBank.length]);

  // ----- Leaderboard data -----
  const [remoteScores, setRemoteScores] = useState<ScoreRecord[]>([]);
  const [dataStatus, setDataStatus] = useState<"loading" | "ready" | "error">(isSupabaseReady ? "loading" : "ready");
  const [online, setOnline] = useState(isOnline);
  const offline = !isSupabaseReady || dataStatus === "error" || !online;
  const [leaderFilter, setLeaderFilter] = useState<LeaderboardFilter>({ categoryId: NO_CATEGORY_FILTER, difficulty: "all", period: "all" });

  // ----- Setup choices -----
  const [selectedCategoryId, setSelectedCategoryId] = useState(seedCategories[0].id);
  const [difficulty, setDifficulty] = useState<Difficulty>("Easy");

  // ----- Session state -----
  const [stage, setStage] = useState<Stage>(previewMode === "quiz" ? "play" : previewMode === "results" ? "results" : "setup");
  const [session, setSession] = useState<Session | null>(() => previewMode === "quiz" || previewMode === "results" ? { mode: "standard", categoryId: "cardio", difficulty: "Easy", seed: 1, questions: buildSession(seedQuestions, { categoryId: "cardio", difficulty: "Easy", count: 5, shuffleQuestions: false, shuffleAnswers: false, seed: 1 }), perQuestion: 30, examSeconds: null } : null);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [pendingOption, setPendingOption] = useState<string | null>(null);
  const [isRevealed, setIsRevealed] = useState(false);
  const [answers, setAnswers] = useState<AnswerRecord[]>([]);
  const [secondsLeft, setSecondsLeft] = useState(30);
  const [examLeft, setExamLeft] = useState(0);
  const [paused, setPaused] = useState(false);
  const [eliminated, setEliminated] = useState<string[]>([]);
  const [fiftyHidden, setFiftyHidden] = useState<string[]>([]);
  const [fiftyUsed, setFiftyUsed] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(previewMode === "results" ? 72 : 0);
  const [lastRecord, setLastRecord] = useState<ScoreRecord | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [speaking, setSpeaking] = useState(false);
  const startedAt = useRef(0);
  const questionStartedAt = useRef(0);
  const pauseStartedAt = useRef<number | null>(null);
  const pausedTotal = useRef(0);
  const nextButton = useRef<HTMLButtonElement>(null);
  const activeSessionId = useRef<string | null>(null);

  // ----- Dialogs and study view -----
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [reportQuestion, setReportQuestion] = useState<QuizQuestion | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearStudyToo, setClearStudyToo] = useState(false);
  const [flashcardIds, setFlashcardIds] = useState<string[] | null>(null);
  const importInput = useRef<HTMLInputElement>(null);

  const view: View = routeView === "setup" ? stage : routeView;
  const goTo = useCallback((target: RouteView) => navigate(ROUTES[target]), [navigate]);

  const reduceMotion = useReducedMotion();
  const { scrollY } = useScroll();
  const auroraOneY = useTransform(scrollY, [0, 1600], [0, reduceMotion ? 0 : 260]);
  const auroraTwoY = useTransform(scrollY, [0, 1600], [0, reduceMotion ? 0 : -220]);
  const gridY = useTransform(scrollY, [0, 1600], [0, reduceMotion ? 0 : 120]);

  // ----- Persistence -----
  useEffect(() => { saveHistory(history); }, [history]);
  useEffect(() => { saveStudy(study); }, [study]);
  useEffect(() => { saveSettings(settings); applyTextScale(settings.textScale); }, [settings]);
  useEffect(() => { saveImportedPacks(packs); }, [packs]);
  useEffect(() => {
    const timer = window.setTimeout(() => savePlayerName(cleanPlayerName(playerName) || DEFAULT_PLAYER_NAME), 300);
    return () => window.clearTimeout(timer);
  }, [playerName]);

  useEffect(() => {
    const update = () => setOnline(isOnline());
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);

  const updateSettings = useCallback((next: Partial<QuizSettings>) => setSettings((current) => ({ ...current, ...next })), []);

  const playerNameRef = useRef(playerName);
  playerNameRef.current = playerName;
  const firstViewRender = useRef(true);
  useEffect(() => {
    if (firstViewRender.current) { firstViewRender.current = false; return; }
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  }, [view, reduceMotion]);

  const loadRemoteData = useCallback(async () => {
    if (!isSupabaseReady) { setDataStatus("ready"); return; }
    setDataStatus("loading");
    try {
      const [loadedCategories, loadedQuestions, loadedScores] = await Promise.all([loadQuizCategories(), loadQuizQuestions(), loadLeaderboardScores()]);
      if (loadedQuestions.length) {
        const nextCategories = loadedCategories.length ? loadedCategories : seedCategories;
        setBaseBank({ categories: nextCategories, questions: loadedQuestions, source: "remote" });
        saveQuestionCache(nextCategories, loadedQuestions);
      }
      setRemoteScores(loadedScores);
      setDataStatus("ready");
    } catch {
      // Unreachable project: keep the cached or built-in questions and the local leaderboard.
      setDataStatus("error");
    }
  }, []);

  useEffect(() => {
    void loadRemoteData();
    const unsubscribe = subscribeToLeaderboard(
      (record) => {
        setRemoteScores((current) => current.some((item) => item.id === record.id) ? current : [record, ...current]);
        if (record.playerName !== playerNameRef.current) toast(`${record.playerName} vient de terminer une série`, { description: `${percentageFor(record.score, record.total)} % de précision · classement mis à jour`, duration: 3500 });
      },
      () => setDataStatus("error"),
    );
    return unsubscribe;
  }, [loadRemoteData]);

  // ----- Derived data -----
  const sessionQuestions = session?.questions ?? [];
  const currentQuestion = sessionQuestions[questionIndex];
  const isExam = session?.examSeconds != null;
  const categoryForId = useCallback((categoryId: string) => categoryId === ALL_CATEGORIES ? { ...MIXED_CATEGORY, questionCount: questionBank.length } : categories.find((category) => category.id === categoryId) ?? seedCategories.find((category) => category.id === categoryId) ?? { ...MIXED_CATEGORY, id: categoryId, name: categoryId, topic: categoryId }, [categories, questionBank.length]);
  const categoryName = useCallback((id: string) => id === ALL_CATEGORIES ? "Mélange" : categoryForId(id).name, [categoryForId]);
  const selectedCategory = categoryForId(selectedCategoryId);
  const score = useMemo(() => scoreAnswers(sessionQuestions, answers), [sessionQuestions, answers]);
  const totalForResult = sessionQuestions.length || 5;
  const resultScore = previewMode === "results" && answers.length === 0 ? 4 : score;
  const resultPercentage = percentageFor(resultScore, totalForResult);
  const grade = gradeForScore(resultScore, totalForResult);
  const rankedHistory = useMemo(() => rankRecords(history), [history]);
  const personalBest = rankedHistory[0];
  const trendValues = useMemo(() => [...history].sort((a, b) => a.createdAt - b.createdAt).slice(-10).map((record) => percentageFor(record.score, record.total)), [history]);
  const averageAccuracy = history.length ? Math.round(history.reduce((sum, record) => sum + percentageFor(record.score, record.total), 0) / history.length) : 0;
  const streakDays = currentStreak(study.activity);
  const bestStreak = Math.max(streakDays, longestStreak(study.activity));
  const answeredToday = todayCount(study.activity);
  const goalPercent = Math.min(100, percentageFor(answeredToday, settings.dailyGoal));
  const earned = useMemo(() => earnedAchievements(history, study.activity, categories.map((category) => category.id)), [history, study.activity, categories]);
  const bankIds = useMemo(() => new Set(questionBank.map((question) => question.id)), [questionBank]);
  const mistakeList = useMemo(() => mistakeIds(study.mistakes).filter((id) => bankIds.has(id)), [study.mistakes, bankIds]);
  const bookmarkList = useMemo(() => study.bookmarks.filter((id) => bankIds.has(id)), [study.bookmarks, bankIds]);
  const dueList = useMemo(() => dueCards(study.leitner).filter((id) => bankIds.has(id)), [study.leitner, bankIds]);
  const boxes = boxCounts(study.leitner);
  const todayKey = localDateKey();
  const dailyDone = history.find((record) => record.mode === "daily" && localDateKey(new Date(record.createdAt)) === todayKey);
  const examPreview = useMemo(() => examSession(questionBank, 1), [questionBank]);
  const plannedCount = settings.questionCount === "all" ? selectedCategory.questionCount : Math.min(settings.questionCount, selectedCategory.questionCount);
  const nameCheck = checkPlayerName(playerName);

  // Leaderboard: the live Supabase list when it works, otherwise the scores kept on this device.
  const leaderboardSource = offline ? history : remoteScores;
  const rankedRecords = useMemo(() => rankRecords(filterRecords(leaderboardSource, leaderFilter)), [leaderboardSource, leaderFilter]);

  // ----- Achievements: one toast per newly earned badge -----
  useEffect(() => {
    const firstRun = readString(ACHIEVEMENTS_KEY) === null;
    const seen = loadSeenAchievements();
    const fresh = newlyEarned(earned, seen);
    if (!fresh.length) return;
    if (!firstRun) fresh.forEach((achievement) => toast.success(`${achievement.emoji} Badge obtenu : ${achievement.title}`, { description: achievement.description }));
    saveSeenAchievements(new Set([...seen, ...earned]));
  }, [earned]);

  // ----- Timers -----
  useEffect(() => {
    if (view !== "play" || !session || paused || !currentQuestion) return;
    if (session.examSeconds != null) {
      const interval = window.setInterval(() => setExamLeft((current) => tickCountdown(current).remaining), 1000);
      return () => window.clearInterval(interval);
    }
    if (isRevealed || session.perQuestion == null) return;
    const interval = window.setInterval(() => setSecondsLeft((current) => tickCountdown(current).remaining), 1000);
    return () => window.clearInterval(interval);
  }, [view, session, paused, isRevealed, currentQuestion?.id]);

  // Screen-reader warnings at 10 s and 5 s, plus a tick sound at 5 s.
  useEffect(() => {
    if (view !== "play" || isRevealed || !session?.perQuestion || session.perQuestion < 15) return;
    if (secondsLeft === 10 || secondsLeft === 5) {
      setAnnouncement(`Plus que ${secondsLeft} secondes.`);
      if (secondsLeft === 5) feedback("tick", settings);
    }
  }, [secondsLeft, view, isRevealed, session?.perQuestion, settings]);

  useEffect(() => {
    if (view !== "play" || !isExam) return;
    if (examLeft === 60) setAnnouncement("Plus qu’une minute pour terminer l’examen.");
  }, [examLeft, view, isExam]);

  useEffect(() => {
    if (view === "play" && currentQuestion) setAnnouncement(`Question ${questionIndex + 1} sur ${sessionQuestions.length}.`);
    stopSpeaking();
    setSpeaking(false);
  }, [view, currentQuestion?.id, questionIndex, sessionQuestions.length]);

  // ----- Session control -----
  const resetSessionState = (next: Session) => {
    setSession(next);
    setAnswers([]);
    setQuestionIndex(0);
    setSelectedOption(null);
    setPendingOption(null);
    setIsRevealed(false);
    setEliminated([]);
    setFiftyHidden([]);
    setFiftyUsed(false);
    setPaused(false);
    setSecondsLeft(next.perQuestion ?? 0);
    setExamLeft(next.examSeconds ?? 0);
    setElapsedSeconds(0);
    setLastRecord(null);
    pausedTotal.current = 0;
    pauseStartedAt.current = null;
    startedAt.current = Date.now();
    questionStartedAt.current = Date.now();
  };

  const startSession = async (config: { mode: QuizMode; categoryId: string; difficulty: Difficulty; questions: QuizQuestion[]; seed: number; examSeconds?: number | null }) => {
    if (isStarting) return;
    if (!config.questions.length) {
      toast.error("Aucune question disponible pour cette série.", { description: "Ajoutez des questions (pack importé) ou choisissez une autre catégorie." });
      return;
    }
    setIsStarting(true);
    activeSessionId.current = null;
    const perQuestion = config.examSeconds ? null : timerSeconds(settings.timer);
    resetSessionState({ mode: config.mode, categoryId: config.categoryId, difficulty: config.difficulty, seed: config.seed, questions: config.questions, perQuestion, examSeconds: config.examSeconds ?? null });
    setStage("play");
    if (routeView !== "setup") goTo("setup");
    setIsStarting(false);
    // Only single-category series fit the public leaderboard table; never block the start on the network.
    const check = checkPlayerName(playerName);
    if (config.mode === "standard" && isSupabaseReady && check.ok && config.questions.length <= 25) {
      try {
        activeSessionId.current = await createQuizSession({ playerName: check.value, categoryId: config.categoryId, difficulty: config.difficulty, questionCount: config.questions.length });
      } catch {
        activeSessionId.current = null;
      }
    }
  };

  const beginQuiz = () => {
    const seed = newSeed();
    const mixed = selectedCategoryId === ALL_CATEGORIES;
    const questions = buildSession(questionBank, { categoryId: selectedCategoryId, difficulty, count: settings.questionCount, shuffleQuestions: settings.shuffle, shuffleAnswers: settings.shuffle, seed });
    void startSession({ mode: mixed ? "mixed" : "standard", categoryId: selectedCategoryId, difficulty, questions, seed });
  };

  const startDaily = () => {
    const questions = dailyChallenge(questionBank, todayKey);
    void startSession({ mode: "daily", categoryId: ALL_CATEGORIES, difficulty, questions, seed: hashString(todayKey) });
  };

  const startExam = () => {
    const seed = newSeed();
    const exam = examSession(questionBank, seed);
    void startSession({ mode: "exam", categoryId: ALL_CATEGORIES, difficulty, questions: exam.questions, seed, examSeconds: exam.totalSeconds });
  };

  const startFromIds = (mode: QuizMode, ids: string[]) => {
    const seed = newSeed();
    const questions = sessionFromIds(questionBank, ids, { seed, shuffleQuestions: settings.shuffle, shuffleAnswers: settings.shuffle, limit: settings.questionCount === "all" ? undefined : Math.max(settings.questionCount, 5) });
    void startSession({ mode, categoryId: ALL_CATEGORIES, difficulty, questions, seed });
  };

  const replay = () => {
    if (!session) return beginQuiz();
    if (session.mode === "daily") return startDaily();
    if (session.mode === "exam") return startExam();
    if (session.mode === "standard" || session.mode === "mixed") {
      const seed = newSeed();
      const questions = buildSession(questionBank, { categoryId: session.categoryId, difficulty: session.difficulty, count: settings.questionCount, shuffleQuestions: settings.shuffle, shuffleAnswers: settings.shuffle, seed });
      return void startSession({ mode: session.mode, categoryId: session.categoryId, difficulty: session.difficulty, questions, seed });
    }
    startFromIds(session.mode, session.questions.map((question) => question.id));
  };

  const missedInSession = useMemo(() => sessionQuestions.filter((question) => answers.find((item) => item.questionId === question.id)?.selected !== question.correctOption), [sessionQuestions, answers]);

  const retryMistakes = () => startFromIds("retry", missedInSession.map((question) => question.id));

  /** Records one answer everywhere (session, mistake bank, spaced repetition, confidence, daily goal). */
  const commitAnswer = (optionId: string, confidence?: Confidence) => {
    if (!currentQuestion || !session || isRevealed) return;
    const correct = optionId === currentQuestion.correctOption;
    const seconds = Math.max(0, Math.round((Date.now() - questionStartedAt.current) / 1000));
    setAnswers((current) => current.some((item) => item.questionId === currentQuestion.id) ? current : [...current, { questionId: currentQuestion.id, selected: optionId, categoryId: currentQuestion.categoryId, confidence, seconds }]);
    setStudy((current) => applyAnswer(current, { questionId: currentQuestion.id, correct, confidence, fromLeitner: session.mode === "leitner" }));
    setSelectedOption(optionId);
    setPendingOption(null);
    if (isExam) return;
    setIsRevealed(true);
    feedback(correct ? "correct" : "wrong", settings);
    setAnnouncement(correct ? "Bonne réponse." : optionId ? `Mauvaise réponse. La bonne réponse était : ${currentQuestion.options.find((option) => option.id === currentQuestion.correctOption)?.label ?? ""}.` : "Temps écoulé.");
    window.setTimeout(() => nextButton.current?.focus({ preventScroll: true }), 120);
  };

  const chooseAnswer = (optionId: string) => {
    if (!currentQuestion || isRevealed || paused) return;
    if (eliminated.includes(optionId) || fiftyHidden.includes(optionId)) return;
    if (isExam) { setSelectedOption(optionId); return; }
    if (settings.askConfidence) { setPendingOption(optionId); return; }
    commitAnswer(optionId);
  };

  const chooseConfidence = (confidence: Confidence) => {
    if (pendingOption) commitAnswer(pendingOption, confidence);
  };

  // Per-question timeout: count the answer picked so far (if any) as given.
  useEffect(() => {
    if (view !== "play" || !session?.perQuestion || isRevealed || secondsLeft > 0 || paused) return;
    commitAnswer(pendingOption ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondsLeft]);

  const activeDuration = () => {
    const pausedNow = pauseStartedAt.current ? Date.now() - pauseStartedAt.current : 0;
    return Math.max(1, Math.round((Date.now() - startedAt.current - pausedTotal.current - pausedNow) / 1000));
  };

  const finishQuiz = async (finalAnswers: AnswerRecord[]) => {
    if (!session) return;
    const durationSeconds = activeDuration();
    setElapsedSeconds(durationSeconds);
    const finalScore = scoreAnswers(session.questions, finalAnswers);
    const check = checkPlayerName(playerName);
    const record: ScoreRecord = {
      id: newId(),
      playerName: check.ok ? check.value : cleanPlayerName(playerName) || DEFAULT_PLAYER_NAME,
      categoryId: session.categoryId,
      score: finalScore,
      total: session.questions.length,
      durationSeconds,
      createdAt: Date.now(),
      difficulty: session.mode === "standard" || session.mode === "mixed" ? session.difficulty : undefined,
      mode: session.mode,
      breakdown: breakdownByCategory(session.questions, finalAnswers),
    };
    setAnswers(finalAnswers);
    setHistory((current) => [record, ...current]);
    setLastRecord(record);
    setStage("results");
    setPaused(false);
    feedback("finish", settings);
    const sessionId = activeSessionId.current;
    if (sessionId && session.mode === "standard") {
      if (!check.ok) {
        toast("Score gardé sur cet appareil", { description: `Nom refusé pour le classement public : ${check.reason}` });
        return;
      }
      const persisted = await preserveLocalOnFailure(() => saveQuizScore({ sessionId, playerName: check.value, categoryId: record.categoryId, difficulty: session.difficulty, score: record.score, total: record.total, durationSeconds }), null);
      if (persisted.persisted && persisted.value) setRemoteScores((current) => current.some((item) => item.id === persisted.value!.id) ? current : [persisted.value!, ...current]);
    }
  };

  const advanceQuestion = () => {
    if (!session || !currentQuestion) return;
    let nextAnswers = answers;
    if (isExam) {
      const entry: AnswerRecord = { questionId: currentQuestion.id, selected: selectedOption ?? "", categoryId: currentQuestion.categoryId };
      nextAnswers = [...answers.filter((item) => item.questionId !== currentQuestion.id), entry];
      setAnswers(nextAnswers);
      setStudy((current) => applyAnswer(current, { questionId: currentQuestion.id, correct: entry.selected === currentQuestion.correctOption }));
    } else if (!isRevealed) return;
    if (questionIndex >= sessionQuestions.length - 1) {
      void finishQuiz(nextAnswers);
      return;
    }
    setQuestionIndex((current) => current + 1);
    setSelectedOption(null);
    setPendingOption(null);
    setIsRevealed(false);
    setEliminated([]);
    setFiftyHidden([]);
    setSecondsLeft(session.perQuestion ?? 0);
    questionStartedAt.current = Date.now();
  };

  // Exam total timer ran out: everything not answered counts as unanswered.
  useEffect(() => {
    if (view !== "play" || !isExam || examLeft > 0 || !session) return;
    const recorded = new Set(answers.map((item) => item.questionId));
    const current = currentQuestion && selectedOption ? [{ questionId: currentQuestion.id, selected: selectedOption, categoryId: currentQuestion.categoryId }] : [];
    const rest = session.questions.filter((question) => !recorded.has(question.id) && !current.some((item) => item.questionId === question.id)).map((question) => ({ questionId: question.id, selected: "", categoryId: question.categoryId }));
    toast("Temps écoulé : l’examen est terminé.");
    void finishQuiz([...answers, ...current, ...rest]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [examLeft]);

  const setPause = (next: boolean) => {
    if (next === paused) return;
    if (next) {
      pauseStartedAt.current = Date.now();
      stopSpeaking();
      setSpeaking(false);
      setAnnouncement("Série en pause.");
    } else {
      if (pauseStartedAt.current) pausedTotal.current += Date.now() - pauseStartedAt.current;
      pauseStartedAt.current = null;
      questionStartedAt.current = Date.now();
      setAnnouncement("Reprise.");
    }
    setPaused(next);
  };

  const togglePause = () => {
    if (view !== "play" || isExam) return;
    setPause(!paused);
  };

  // Leaving a running series for another page pauses it (the timer would otherwise look frozen but the clock keeps going).
  const routeRef = useRef(routeView);
  useEffect(() => {
    const previous = routeRef.current;
    routeRef.current = routeView;
    if (previous === "setup" && routeView !== "setup" && stage === "play" && session && !isExam && !isRevealed) setPause(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeView]);

  const toggleEliminate = (optionId: string) => {
    if (isRevealed || paused || fiftyHidden.includes(optionId)) return;
    setEliminated((current) => current.includes(optionId) ? current.filter((id) => id !== optionId) : [...current, optionId]);
    if (pendingOption === optionId) setPendingOption(null);
    if (selectedOption === optionId && isExam) setSelectedOption(null);
  };

  const applyFiftyFifty = () => {
    if (!currentQuestion || fiftyUsed || isRevealed || isExam || !session) return;
    const hidden = fiftyFifty(currentQuestion, session.seed);
    if (!hidden.length) return;
    setFiftyHidden(hidden);
    setFiftyUsed(true);
    if (pendingOption && hidden.includes(pendingOption)) setPendingOption(null);
    setAnnouncement(`Indice 50/50 : ${hidden.length} mauvaise${hidden.length > 1 ? "s" : ""} réponse${hidden.length > 1 ? "s" : ""} retirée${hidden.length > 1 ? "s" : ""}.`);
  };

  const toggleBookmark = (questionId: string) => {
    const has = study.bookmarks.includes(questionId);
    setStudy((current) => ({ ...current, bookmarks: current.bookmarks.includes(questionId) ? current.bookmarks.filter((id) => id !== questionId) : [...current.bookmarks, questionId] }));
    setAnnouncement(has ? "Retirée de « À revoir »." : "Ajoutée à « À revoir ».");
    toast(has ? "Retirée de « À revoir »" : "Ajoutée à « À revoir »", { duration: 1600 });
  };

  const readAloud = () => {
    if (!currentQuestion) return;
    if (speaking) { stopSpeaking(); setSpeaking(false); return; }
    if (speak(questionSpeechText(currentQuestion), () => setSpeaking(false))) setSpeaking(true);
  };

  const quitSession = () => {
    stopSpeaking();
    setStage("setup");
    setSession(null);
    setAnswers([]);
    setQuestionIndex(0);
    setSelectedOption(null);
    setPendingOption(null);
    setIsRevealed(false);
    setPaused(false);
  };

  const resetToSetup = () => {
    quitSession();
    goTo("setup");
  };

  // ----- Keyboard shortcuts -----
  const keyActions = useRef({ choose: (_id: string) => {}, next: () => {}, pause: () => {}, eliminate: (_id: string) => {}, confidence: (_c: Confidence) => {}, fifty: () => {}, read: () => {}, bookmark: () => {} });
  keyActions.current = { choose: chooseAnswer, next: advanceQuestion, pause: togglePause, eliminate: toggleEliminate, confidence: chooseConfidence, fifty: applyFiftyFifty, read: readAloud, bookmark: () => currentQuestion && toggleBookmark(currentQuestion.id) };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) return;
      if (target?.closest("dialog[open]")) return;
      if (event.key === "?") { event.preventDefault(); setShortcutsOpen(true); return; }
      if (view !== "play" || !currentQuestion) return;
      const key = event.key.toLowerCase();
      if (key === "p") { event.preventDefault(); keyActions.current.pause(); return; }
      if (paused) return;
      if (key === "l") { event.preventDefault(); keyActions.current.read(); return; }
      if (key === "m") { event.preventDefault(); keyActions.current.bookmark(); return; }
      if (!isRevealed) {
        if (pendingOption && (key === "s" || key === "h" || key === "g")) {
          event.preventDefault();
          keyActions.current.confidence(key === "s" ? "sure" : key === "h" ? "unsure" : "guess");
          return;
        }
        if (key === "f") { event.preventDefault(); keyActions.current.fifty(); return; }
        const letterIndex = key.length === 1 ? key.charCodeAt(0) - 97 : -1;
        const byLetter = letterIndex >= 0 && letterIndex < currentQuestion.options.length ? currentQuestion.options[letterIndex] : undefined;
        const byNumber = /^[1-9]$/.test(key) ? currentQuestion.options[Number(key) - 1] : undefined;
        const option = byLetter ?? byNumber;
        if (option) {
          event.preventDefault();
          if (event.shiftKey) keyActions.current.eliminate(option.id);
          else keyActions.current.choose(option.id);
          return;
        }
        if (isExam && selectedOption && ((key === "enter" && target?.tagName !== "BUTTON") || key === "arrowright")) { event.preventDefault(); keyActions.current.next(); }
      } else if ((key === "enter" && target?.tagName !== "BUTTON") || key === "arrowright") {
        event.preventDefault();
        keyActions.current.next();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [view, isRevealed, currentQuestion, paused, pendingOption, isExam, selectedOption]);

  // ----- Swipe left to continue on phones -----
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (event: TouchEvent) => {
    const touch = event.touches[0];
    touchStart.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
  };
  const onTouchEnd = (event: TouchEvent) => {
    const start = touchStart.current;
    touchStart.current = null;
    const touch = event.changedTouches[0];
    if (!start || !touch || paused) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (dx < -70 && Math.abs(dy) < 50 && (isRevealed || (isExam && selectedOption))) advanceQuestion();
  };

  // ----- Confetti on high scores -----
  useEffect(() => {
    if (view === "results" && isHighScore(resultScore, totalForResult)) {
      const timer = window.setTimeout(() => {
        void import("canvas-confetti").then(({ default: confetti }) => confetti({ particleCount: 150, spread: 74, startVelocity: 38, origin: { y: 0.58 }, colors: ["#33e6ff", "#9c7cff", "#ff54ca", "#f8fbff"], disableForReducedMotion: true })).catch(() => undefined);
      }, 420);
      return () => window.clearTimeout(timer);
    }
  }, [view, resultScore, totalForResult]);

  // ----- Results helpers -----
  const resultCategoryLabel = session ? (session.categoryId === ALL_CATEGORIES ? MODE_LABELS[session.mode] : categoryForId(session.categoryId).name) : selectedCategory.name;
  const previousBest = lastRecord ? bestFor(history, lastRecord.categoryId, lastRecord.difficulty, lastRecord.id) : undefined;
  const newRecord = lastRecord ? isPersonalBest(history, lastRecord) && history.some((record) => record.id !== lastRecord.id && record.categoryId === lastRecord.categoryId && record.difficulty === lastRecord.difficulty) : false;
  const resultBreakdown = lastRecord?.breakdown ? Object.entries(lastRecord.breakdown) : [];
  const shareInput = { score: resultScore, total: totalForResult, percentage: resultPercentage, gradeLabel: grade.label, categoryName: resultCategoryLabel, difficulty: lastRecord?.difficulty, duration: formatDuration(elapsedSeconds), dateLabel: new Date().toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric" }) };

  const shareScore = async () => {
    const text = shareText(shareInput);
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

  const shareImage = async () => {
    const canvas = drawShareCard(shareInput);
    const blob = canvas ? await canvasToBlob(canvas) : null;
    if (!blob) { toast.error("Impossible de créer l’image sur ce navigateur."); return; }
    const file = new File([blob], `f93-quiz-${resultPercentage}.png`, { type: "image/png" });
    try {
      if (navigator.canShare?.({ files: [file] }) && navigator.share) {
        await navigator.share({ files: [file], title: "Résultat F93 Quiz", text: shareText(shareInput) });
        return;
      }
    } catch (error) {
      if ((error as DOMException)?.name === "AbortError") return;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success("Image du résultat téléchargée.");
  };

  const printResults = () => {
    document.querySelectorAll<HTMLDetailsElement>(".answer-review details").forEach((item) => { item.open = true; });
    window.print();
  };

  // ----- History tools -----
  const exportJson = () => {
    const bundle = buildExport(history, study as unknown as Record<string, unknown>);
    downloadText(`f93-quiz-progression-${todayKey}.json`, JSON.stringify(bundle, null, 2), "application/json");
  };
  const exportCsv = () => downloadText(`f93-quiz-historique-${todayKey}.csv`, `﻿${historyToCsv(history, categoryName)}`, "text/csv;charset=utf-8");
  const importFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 5_000_000) { toast.error("Fichier trop volumineux."); return; }
    const parsed = parseImport(await file.text());
    if (importInput.current) importInput.current.value = "";
    if (parsed.error) { toast.error(parsed.error); return; }
    const merged = mergeHistory(history, parsed.history);
    setHistory(merged.records);
    if (parsed.study) setStudy((current) => mergeStudy(current, sanitizeStudy(parsed.study)));
    toast.success(`${merged.added} série${merged.added > 1 ? "s" : ""} ajoutée${merged.added > 1 ? "s" : ""}${parsed.study ? ", révisions fusionnées" : ""}.`);
  };
  const clearAll = () => {
    setHistory([]);
    if (clearStudyToo) {
      clearStudy();
      setStudy(loadStudy());
    }
    setConfirmClear(false);
    setClearStudyToo(false);
    toast.success("Historique effacé sur cet appareil.");
  };

  // ----- Flashcards -----
  const flashcardQuestions = useMemo(() => (flashcardIds ?? []).map((id) => questionBank.find((question) => question.id === id)).filter((question): question is QuizQuestion => Boolean(question)), [flashcardIds, questionBank]);
  const openFlashcards = () => setFlashcardIds([...new Set([...dueList, ...bookmarkList, ...mistakeList])]);
  const flashcardResult = (questionId: string, known: boolean) => {
    setStudy((current) => {
      const inDeck = Boolean(current.leitner[questionId]);
      return { ...current, leitner: known && !inDeck ? current.leitner : leitnerReview(current.leitner, questionId, known) };
    });
  };

  const timerLabel = settings.timer === "off" ? "Sans chrono" : `${settings.timer} s`;
  const perQuestion = session?.perQuestion ?? null;
  const ringFraction = isExam ? (session?.examSeconds ? examLeft / session.examSeconds : 0) : perQuestion ? secondsLeft / perQuestion : 1;
  const timerText = isExam ? formatDuration(examLeft) : perQuestion ? `00:${secondsLeft.toString().padStart(2, "0")}` : "∞";
  const urgent = isExam ? examLeft <= 60 : perQuestion != null && secondsLeft <= Math.min(8, Math.round(perQuestion / 3));
  const currentBookmarked = currentQuestion ? study.bookmarks.includes(currentQuestion.id) : false;

  return (
    <main className="quiz-app-shell">
      <ScrollProgress />
      <motion.div className="aurora aurora-one" style={{ y: auroraOneY }} />
      <motion.div className="aurora aurora-two" style={{ y: auroraTwoY }} />
      <motion.div className="dot-matrix" style={{ y: gridY }} />
      <a className="skip-link" href="#contenu">Aller au contenu</a>
      <header className="site-header glass-panel">
        <button className="brand-mark" onClick={resetToSetup} aria-label="Retour à l’accueil F93 Quiz">
          <span className="brand-orb"><Sparkles size={17} /></span>
          <span><strong>F93</strong><em>Quiz</em></span>
        </button>
        <nav aria-label="Navigation principale">
          {navItems.map((item) => {
            const active = routeView === item.view;
            return <a key={item.view} href={ROUTES[item.view]} className={active ? "nav-active" : ""} aria-current={active ? "page" : undefined} onClick={(event) => { event.preventDefault(); goTo(item.view); }}>{active && <motion.span layoutId="nav-pill" className="nav-pill" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}<span>{item.label}</span></a>;
          })}
        </nav>
        <div className="header-tools">
          <div className={`header-status ${offline ? "is-offline" : ""}`} title={offline ? "Hors ligne : scores gardés sur cet appareil" : "Classement en direct"}>{offline ? <><WifiOff size={13} />Hors ligne · scores locaux</> : <><span className="status-dot" />Classement en direct</>}</div>
          <button type="button" className="icon-button" onClick={() => setSettingsOpen(true)} aria-label="Réglages (thème, taille du texte, sons)"><Settings size={18} /></button>
        </div>
      </header>
      {!online && <div className="offline-banner" role="status"><WifiOff size={15} />Vous êtes hors ligne : le quiz fonctionne, vos scores sont gardés sur cet appareil.</div>}

      <div id="contenu" tabIndex={-1} className="content-anchor" />
      <AnimatePresence mode="wait">
        {view === "setup" && (
          <motion.section key="setup" className="setup-flow" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={{ duration: 0.38 }}>
            <section className="hero-band" aria-labelledby="hero-title">
              <div className="hero-floor" aria-hidden="true" />
              <div className="hero-copy">
                <p className="eyebrow"><Zap size={14} /> Révision clinique ciblée</p>
                <h1 id="hero-title">Affûtez votre jugement.<br /><span>Maîtrisez la prochaine question.</span></h1>
                <p className="hero-summary">Une expérience de quiz précise pour réviser avec calme et efficacité. Choisissez une catégorie, réglez le niveau et le chrono, puis lancez une série ciblée.</p>
                <div className="hero-actions">
                  <Magnetic><button className="launch-button hero-cta" onClick={() => scrollToId("configurer")}>Configurer ma série <ArrowRight size={18} /></button></Magnetic>
                  <button className="secondary-button hero-secondary" onClick={startDaily}><CalendarDays size={16} />Défi du jour</button>
                </div>
                <div className="hero-metrics">
                  <span><strong>{settings.timer === "off" ? "Libre" : `${settings.timer} s`}</strong> par question</span><i />
                  <span><strong><AnimatedCounter value={questionBank.length} /></strong> questions disponibles</span><i />
                  <span><strong>{streakDays} j</strong> de suite</span>
                </div>
              </div>
              <Suspense fallback={<div className="hero-stage" aria-hidden="true" />}><Hero3D /></Suspense>
              <button className="scroll-cue" onClick={() => scrollToId("categories")} aria-label="Défiler vers les catégories"><span /></button>
            </section>

            <Reveal as="section" className="carousel-band" id="categories">
              <div className="section-heading"><div><p className="eyebrow">Sélection de catégorie</p><h2>Choisissez un axe clinique</h2></div><p>Chaque catégorie ouvre un parcours d’étude ciblé. Glissez, utilisez les flèches ou le clavier.</p></div>
              <Suspense fallback={<div className="coverflow coverflow-loading" aria-busy="true">Chargement des catégories…</div>}>
                <CategoryCarousel categories={carouselCategories} selectedId={selectedCategoryId} onSelect={(category) => setSelectedCategoryId(category.id)} />
              </Suspense>
            </Reveal>

            <section className="console-band" id="configurer" aria-label="Préparer la série">
              <Reveal className="console-reveal">
                <TiltCard className="launch-console glass-panel" max={3}>
                <div className="console-head"><div><span className="console-kicker">Nouvelle session ciblée</span><h2>Préparez votre série</h2></div><span className="pulse-chip">Prêt</span></div>
                <label className="field-label" htmlFor="player-name">Identité du joueur</label>
                <input id="player-name" className="player-input" value={playerName} onChange={(event) => setPlayerName(event.target.value)} onBlur={() => setPlayerName((current) => cleanPlayerName(current) || DEFAULT_PLAYER_NAME)} maxLength={30} placeholder="Votre nom" autoComplete="nickname" aria-describedby="player-name-help" aria-invalid={!nameCheck.ok} />
                <small id="player-name-help" className={`field-help ${nameCheck.ok ? "" : "field-error"}`}>{nameCheck.ok ? "Gardé sur cet appareil. Affiché au classement." : `${nameCheck.reason} Vos scores restent sur cet appareil.`}</small>
                <div className="topic-preview">
                  <span className={`topic-icon ${selectedCategory.accent}`}>{(() => { const Icon = iconFor(selectedCategory.icon); return <Icon size={20} />; })()}</span>
                  <div><span>Sujet sélectionné</span><strong>{selectedCategory.topic}</strong></div>
                  <span className="question-count">{questionCountLabel(selectedCategory.questionCount)}</span>
                </div>
                {selectedCategory.intro && selectedCategory.intro.length > 0 && (
                  <details className="intro-card" open>
                    <summary>Ce qu’il faut savoir</summary>
                    <ul>{selectedCategory.intro.map((line) => <li key={line}>{line}</li>)}</ul>
                  </details>
                )}
                {selectedCategory.questionCount > 0 && settings.questionCount !== "all" && selectedCategory.questionCount < settings.questionCount && <p className="console-note">Cette catégorie ne contient que {questionCountLabel(selectedCategory.questionCount).toLowerCase()} pour l’instant : la série sera plus courte.</p>}
                <label className="field-label" id="difficulty-label">Réglage du niveau</label>
                <div className="difficulty-picker" role="radiogroup" aria-label="Niveau de difficulté">
                  {difficultyOptions.map((option) => <button key={option.value} role="radio" aria-checked={difficulty === option.value} className={difficulty === option.value ? "difficulty-selected" : ""} onClick={() => setDifficulty(option.value)}><strong>{option.value}</strong><small>{option.caption}</small></button>)}
                </div>
                <div className="option-grid">
                  <div>
                    <span className="field-label" id="count-label">Questions</span>
                    <div className="segmented" role="radiogroup" aria-labelledby="count-label">
                      {countOptions.map((option) => <button type="button" key={String(option.value)} role="radio" aria-checked={settings.questionCount === option.value} className={settings.questionCount === option.value ? "is-on" : ""} onClick={() => updateSettings({ questionCount: option.value })}>{option.label}</button>)}
                    </div>
                  </div>
                  <div>
                    <span className="field-label" id="timer-label">Chrono par question</span>
                    <div className="segmented" role="radiogroup" aria-labelledby="timer-label">
                      {timerOptions.map((option) => <button type="button" key={String(option.value)} role="radio" aria-checked={settings.timer === option.value} className={settings.timer === option.value ? "is-on" : ""} onClick={() => updateSettings({ timer: option.value })}>{option.label}</button>)}
                    </div>
                  </div>
                </div>
                <label className="check-row"><input type="checkbox" checked={settings.shuffle} onChange={(event) => updateSettings({ shuffle: event.target.checked })} /><span>Mélanger l’ordre des questions et des réponses</span></label>
                <button className="launch-button" onClick={beginQuiz} disabled={isStarting || plannedCount === 0}>{isStarting ? "Préparation de votre série…" : plannedCount === 0 ? "Aucune question dans cette catégorie" : `Démarrer une série de ${plannedCount} question${plannedCount > 1 ? "s" : ""}`} <ArrowRight size={18} /></button>
                </TiltCard>
              </Reveal>
              <div className="steps-panel">
                <div className="special-modes">
                  <div className="glass-panel goal-card" aria-label="Objectif du jour">
                    <div className="goal-ring" style={{ "--goal": `${goalPercent}%` } as React.CSSProperties} aria-hidden="true"><span>{answeredToday}</span></div>
                    <div><strong>Objectif du jour : {answeredToday} / {settings.dailyGoal} questions</strong><small>{answeredToday >= settings.dailyGoal ? "Objectif atteint, bravo !" : `Encore ${settings.dailyGoal - answeredToday} pour l’atteindre.`} <Flame size={12} /> {streakDays} jour{streakDays > 1 ? "s" : ""} de suite</small></div>
                  </div>
                  <button type="button" className="glass-panel mode-card" onClick={startDaily}>
                    <CalendarDays size={20} /><span><strong>Défi du jour</strong><small>{dailyDone ? `Fait aujourd’hui : ${dailyDone.score}/${dailyDone.total}. Rejouer ?` : `Les mêmes ${Math.min(5, questionBank.length)} questions pour tout le monde aujourd’hui.`}</small></span><ArrowRight size={16} />
                  </button>
                  <button type="button" className="glass-panel mode-card" onClick={startExam}>
                    <GraduationCap size={20} /><span><strong>Examen blanc</strong><small>{examPreview.questions.length} questions mélangées, sans correction avant la fin, {Math.round(examPreview.totalSeconds / 60)} min au total.</small></span><ArrowRight size={16} />
                  </button>
                </div>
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
              <div><strong><AnimatedCounter value={history.length} /></strong><span>séries enregistrées</span></div>
              <div><strong><AnimatedCounter value={personalBest ? percentageFor(personalBest.score, personalBest.total) : 0} suffix=" %" /></strong><span>votre meilleur score</span></div>
            </Reveal>
          </motion.section>
        )}

        {view === "play" && currentQuestion && session && (
          <motion.section key="play" className="play-layout" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
            <div className="quiz-topline">
              <button onClick={resetToSetup} className="back-link"><ChevronLeft size={17} />Quitter la série</button>
              <div className="session-meta"><span>{session.categoryId === ALL_CATEGORIES ? MODE_LABELS[session.mode] : categoryForId(session.categoryId).name}</span><i /> <span>{session.categoryId === ALL_CATEGORIES ? categoryName(currentQuestion.categoryId) : session.difficulty}</span></div>
              <div className="topline-right">
                {!isExam && <button type="button" className={`icon-button pause-button ${paused ? "is-on" : ""}`} onClick={togglePause} aria-pressed={paused} aria-label={paused ? "Reprendre (P)" : "Mettre en pause (P)"}>{paused ? <Play size={16} /> : <Pause size={16} />}</button>}
                <div className={`timer ${urgent ? "timer-urgent" : ""}`} role="timer" aria-label={isExam ? `Temps restant pour l’examen : ${formatDuration(examLeft)}` : perQuestion ? `Temps restant : ${secondsLeft} secondes` : "Sans chronomètre"}>
                  <svg className="timer-ring" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15.5" className="timer-ring-track" /><circle cx="18" cy="18" r="15.5" className="timer-ring-fill" style={{ strokeDashoffset: `${(1 - ringFraction) * 97.4}` }} /></svg>
                  {timerText}
                </div>
              </div>
            </div>
            <div className="progress-wrap" aria-label={`Question ${questionIndex + 1} sur ${sessionQuestions.length}`}><div className="progress-label"><span>Question {questionIndex + 1} <em>/ {sessionQuestions.length}</em></span><strong>{Math.round(((questionIndex + 1) / sessionQuestions.length) * 100)}%</strong></div><div className="progress-track"><motion.div className="progress-fill" animate={{ width: `${((questionIndex + 1) / sessionQuestions.length) * 100}%` }} /></div><div className="progress-steps" aria-hidden="true">{sessionQuestions.map((question, index) => { const answer = answers.find((item) => item.questionId === question.id); return <span key={question.id} className={answer ? (isExam ? "step-done" : answer.selected === question.correctOption ? "step-ok" : "step-miss") : index === questionIndex ? "step-now" : ""} />; })}</div></div>
            <AnimatePresence mode="wait">
              <motion.div key={currentQuestion.id} className={`question-stage ${paused ? "is-paused" : ""}`} initial={{ opacity: 0, x: 34, rotateY: 4 }} animate={{ opacity: 1, x: 0, rotateY: 0 }} exit={{ opacity: 0, x: -30, rotateY: -4 }} transition={{ type: "spring", stiffness: 260, damping: 28 }}>
                <div className="question-label"><span>{isExam ? "Examen blanc" : "Question clinique"}</span><div><span className="signal-dot" /> {paused ? "en pause" : "en cours"}</div></div>
                <div className="question-tools">
                  {speechSupported() && <button type="button" className={`tool-chip ${speaking ? "is-on" : ""}`} onClick={readAloud} aria-pressed={speaking} disabled={paused}><Volume2 size={14} />{speaking ? "Arrêter" : "Écouter"}</button>}
                  <button type="button" className={`tool-chip ${currentBookmarked ? "is-on" : ""}`} onClick={() => toggleBookmark(currentQuestion.id)} aria-pressed={currentBookmarked}>{currentBookmarked ? <BookmarkCheck size={14} /> : <Bookmark size={14} />}À revoir</button>
                  {!isExam && <button type="button" className="tool-chip" onClick={applyFiftyFifty} disabled={fiftyUsed || isRevealed || paused || currentQuestion.options.length < 3}>50/50{fiftyUsed ? " (utilisé)" : ""}</button>}
                  <button type="button" className="tool-chip tool-help" onClick={() => setShortcutsOpen(true)} aria-label="Raccourcis clavier (?)"><Keyboard size={14} /></button>
                </div>
                <h1 className="scalable-text">{currentQuestion.prompt}</h1>
                {paused && <div className="pause-overlay" role="dialog" aria-modal="false" aria-label="Série en pause"><Pause size={26} /><strong>Série en pause</strong><span>La question est masquée pendant la pause.</span><button type="button" className="primary-button compact" onClick={togglePause} autoFocus><Play size={16} />Reprendre</button></div>}
                <div className="answer-grid" aria-hidden={paused}>
                  {currentQuestion.options.map((option, index) => {
                    const selected = selectedOption === option.id;
                    const pending = pendingOption === option.id;
                    const correct = option.id === currentQuestion.correctOption;
                    const struck = eliminated.includes(option.id);
                    const hidden = fiftyHidden.includes(option.id);
                    const letter = letterFor(index);
                    const tone = isRevealed ? (correct ? "answer-correct" : selected ? "answer-incorrect" : "answer-muted") : isExam && selected ? "answer-picked" : pending ? "answer-picked" : "";
                    return <div key={option.id} className={`answer-cell ${struck || hidden ? "answer-eliminated" : ""}`}>
                      <motion.button className={`answer-shell ${tone} ${isRevealed ? "answer-revealed" : ""}`} onClick={() => chooseAnswer(option.id)} disabled={isRevealed || paused || hidden} aria-disabled={struck || undefined} aria-pressed={isExam || settings.askConfidence ? (selected || pending) : undefined} aria-label={`${letter} : ${option.label}${struck ? " (barrée)" : ""}${hidden ? " (retirée par 50/50)" : ""}`} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 + index * 0.06 }} whileHover={isRevealed || struck ? undefined : { y: -4 }} whileTap={isRevealed || struck ? undefined : { scale: 0.98 }}>
                        <span className="answer-flipper"><span className="answer-face answer-front" aria-hidden={isRevealed}><b>{letter}</b><span className="scalable-text">{option.label}</span><span className="answer-select">{isExam ? "Sélectionner" : "Choisir"} <kbd>{letter}</kbd><ArrowRight size={15} /></span></span><span className="answer-face answer-back" aria-hidden={!isRevealed}><b>{correct ? <Check size={18} /> : selected ? <X size={18} /> : "·"}</b><span>{correct ? "Bonne réponse" : selected ? "Pas cette fois" : "Revoir"}</span><small className="scalable-text">{correct ? currentQuestion.explanation : option.label}</small></span></span>
                      </motion.button>
                      {!isRevealed && !hidden && <button type="button" className={`eliminate-button ${struck ? "is-on" : ""}`} onClick={() => toggleEliminate(option.id)} aria-pressed={struck} aria-label={struck ? `Rétablir la réponse ${letter}` : `Barrer la réponse ${letter}`} disabled={paused}><X size={13} /></button>}
                    </div>;
                  })}
                </div>
                <p className="keyboard-hint">Astuce : touches <kbd>A</kbd>–<kbd>D</kbd> pour répondre, <kbd>Maj</kbd>+lettre pour barrer, <kbd>P</kbd> pause, <kbd>?</kbd> aide.</p>
              </motion.div>
            </AnimatePresence>
            <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">{announcement}</div>
            <AnimatePresence>
              {pendingOption && !isRevealed && !isExam && !paused && (
                <motion.div className="reveal-panel confidence-panel" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                  <p><strong>Avant la correction : quel est votre niveau de confiance ?</strong><small>Réponse choisie : {letterFor(currentQuestion.options.findIndex((option) => option.id === pendingOption))}. Vous pouvez encore en choisir une autre.</small></p>
                  <div className="confidence-buttons" role="group" aria-label="Niveau de confiance">
                    {(Object.keys(CONFIDENCE_LABELS) as Confidence[]).map((key) => <button type="button" key={key} onClick={() => chooseConfidence(key)}>{CONFIDENCE_LABELS[key]} <kbd>{key === "sure" ? "S" : key === "unsure" ? "H" : "G"}</kbd></button>)}
                  </div>
                </motion.div>
              )}
              {isExam && !paused && (
                <motion.div className="reveal-panel exam-panel" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                  <div><span><ClipboardList size={18} /></span><p><strong>{selectedOption ? `Réponse ${letterFor(currentQuestion.options.findIndex((option) => option.id === selectedOption))} sélectionnée.` : "Choisissez une réponse."}</strong><small>Pas de correction avant la fin de l’examen. Une question sans réponse compte comme fausse.</small></p></div>
                  <button ref={nextButton} onClick={advanceQuestion}>{questionIndex === sessionQuestions.length - 1 ? "Terminer l’examen" : selectedOption ? "Valider et continuer" : "Passer"}<ArrowRight size={17} /></button>
                </motion.div>
              )}
              {isRevealed && !isExam && <motion.div className={`reveal-panel ${selectedOption === currentQuestion.correctOption ? "reveal-success" : "reveal-retry"}`} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}><div><span>{selectedOption === currentQuestion.correctOption ? <Check size={18} /> : <Brain size={18} />}</span><p><strong>{selectedOption === currentQuestion.correctOption ? "Compris." : selectedOption ? "Transformez l’erreur en repère." : "Temps écoulé."}</strong><small className="scalable-text">{currentQuestion.explanation}</small>{currentQuestion.source && <small className="source-line">Source : {currentQuestion.source}</small>}<button type="button" className="inline-link" onClick={() => setReportQuestion(currentQuestion)}><Flag size={12} />Signaler une erreur</button></p></div><button ref={nextButton} onClick={advanceQuestion}>{questionIndex === sessionQuestions.length - 1 ? "Voir le résultat" : "Question suivante"}<ArrowRight size={17} /></button></motion.div>}
            </AnimatePresence>
          </motion.section>
        )}

        {view === "play" && !currentQuestion && (
          <motion.section key="play-empty" className="data-layout" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <div className="empty-state glass-panel"><Target size={26} /><strong>Aucune série en cours.</strong><span>Choisissez une catégorie et lancez une série.</span><button className="secondary-button" onClick={resetToSetup}>Préparer une série</button></div>
          </motion.section>
        )}

        {view === "results" && (
          <motion.section key="results" className="results-layout" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
            <div className="result-orbit orbit-one" /><div className="result-orbit orbit-two" />
            <div className="result-card glass-panel">
              <p className="eyebrow"><Trophy size={14} /> {session ? MODE_LABELS[session.mode] : "Série"} terminée</p>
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
              <h1><AnimatedCounter value={resultScore} duration={0.9} /><em> / {sessionQuestions.length}</em></h1>
              <p className="result-message">{grade.message}</p>
              <p className="result-context">{resultCategoryLabel}{lastRecord?.difficulty ? ` · ${lastRecord.difficulty}` : ""}</p>
              <div className="result-stats"><span><strong><AnimatedCounter value={resultPercentage} suffix="%" /></strong>précision</span><span><strong>{formatDuration(elapsedSeconds)}</strong>temps de concentration</span><span><strong>{previousBest ? `${percentageFor(previousBest.score, previousBest.total)}%` : "—"}</strong>record précédent{lastRecord?.difficulty ? ` (${lastRecord.difficulty})` : ""}</span></div>
              {newRecord && <div className="high-score-banner"><Sparkles size={17} /><span>Nouveau record personnel pour {resultCategoryLabel}{lastRecord?.difficulty ? ` en ${lastRecord.difficulty}` : ""} !</span></div>}
              {!newRecord && isHighScore(resultScore, sessionQuestions.length) && <div className="high-score-banner"><Sparkles size={17} /><span>Excellent résultat : il rejoint votre historique{!offline && session?.mode === "standard" ? " et le classement en direct" : ""}.</span></div>}
              {resultBreakdown.length > 1 && (
                <div className="breakdown">
                  <p className="mini-label">Résultat par catégorie</p>
                  <ul>{resultBreakdown.map(([id, value]) => { const percent = percentageFor(value.correct, value.total); return <li key={id}><span>{categoryName(id)}</span><span className="stat-meter" aria-hidden="true"><i style={{ width: `${percent}%` }} className={percent >= 80 ? "good" : percent >= 60 ? "mid" : "low"} /></span><strong>{value.correct}/{value.total}</strong></li>; })}</ul>
                </div>
              )}
              <p className="goal-line"><Target size={14} /> Objectif du jour : {answeredToday} / {settings.dailyGoal} questions{answeredToday >= settings.dailyGoal ? " — atteint !" : ""}</p>
              <div className="result-actions"><button className="secondary-button" onClick={shareScore}><Share2 size={17} />Partager le score</button><Magnetic className="magnetic-fill"><button className="primary-button" onClick={replay}><RotateCcw size={17} />Rejouer</button></Magnetic></div>
              <div className="result-actions result-actions-secondary">
                {missedInSession.length > 0 && <button className="secondary-button" onClick={retryMistakes}><Target size={17} />Refaire mes erreurs ({missedInSession.length})</button>}
                <button className="secondary-button" onClick={() => void shareImage()}><ImageIcon size={17} />Image du résultat</button>
                <button className="secondary-button" onClick={printResults}><Printer size={17} />Imprimer / PDF</button>
              </div>
              {answers.length > 0 && (
                <div className="answer-review">
                  <p className="mini-label">Revoir la série</p>
                  {sessionQuestions.map((question, index) => {
                    const answer = answers.find((item) => item.questionId === question.id);
                    const isCorrect = answer?.selected === question.correctOption;
                    const chosen = question.options.find((option) => option.id === answer?.selected);
                    const right = question.options.find((option) => option.id === question.correctOption);
                    const marked = study.bookmarks.includes(question.id);
                    return (
                      <details key={question.id} className={`review-item ${isCorrect ? "review-ok" : "review-miss"}`}>
                        <summary><span className="review-icon">{isCorrect ? <Check size={14} /> : <X size={14} />}</span><span className="review-q"><em>Q{index + 1}</em>{question.prompt}</span><ChevronDown className="review-chevron" size={16} /></summary>
                        <div className="review-body">
                          <p><span>Votre réponse</span>{chosen ? chosen.label : "Sans réponse"}</p>
                          {!isCorrect && <p><span>Bonne réponse</span>{right?.label}</p>}
                          {answer?.confidence && <p><span>Confiance</span>{CONFIDENCE_LABELS[answer.confidence]}</p>}
                          <p className="review-why">{question.explanation}</p>
                          {question.source && <p className="source-line">Source : {question.source}</p>}
                          <div className="review-tools"><button type="button" className="inline-link" onClick={() => toggleBookmark(question.id)} aria-pressed={marked}>{marked ? <BookmarkCheck size={12} /> : <Bookmark size={12} />}{marked ? "Dans « À revoir »" : "À revoir"}</button><button type="button" className="inline-link" onClick={() => setReportQuestion(question)}><Flag size={12} />Signaler une erreur</button></div>
                        </div>
                      </details>
                    );
                  })}
                </div>
              )}
              <button className="text-button" onClick={() => goTo("leaderboard")}>Voir le classement <ArrowRight size={15} /></button>
            </div>
          </motion.section>
        )}

        {view === "study" && (
          <motion.section key="study" className="data-layout" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <div className="data-heading">
              <div><p className="eyebrow"><Layers size={14} /> Révision personnelle</p><h1>Réviser</h1><p>Vos erreurs, vos questions « À revoir » et la révision espacée, gardées sur cet appareil.</p></div>
            </div>
            {flashcardIds ? (
              <Flashcards questions={flashcardQuestions} categoryName={categoryName} onResult={flashcardResult} onExit={() => setFlashcardIds(null)} />
            ) : (
              <>
                <div className="study-grid">
                  <div className="glass-panel study-card">
                    <span className="study-count">{mistakeList.length}</span>
                    <strong>Mes erreurs</strong>
                    <p>Questions manquées. Une erreur sort de la liste après deux bonnes réponses de suite.</p>
                    <button className="secondary-button" onClick={() => startFromIds("mistakes", mistakeList)} disabled={!mistakeList.length}><Target size={16} />Revoir mes erreurs</button>
                  </div>
                  <div className="glass-panel study-card">
                    <span className="study-count">{bookmarkList.length}</span>
                    <strong>À revoir</strong>
                    <p>Les questions que vous avez marquées pendant une série.</p>
                    <button className="secondary-button" onClick={() => startFromIds("bookmarks", bookmarkList)} disabled={!bookmarkList.length}><Bookmark size={16} />Jouer ces questions</button>
                  </div>
                  <div className="glass-panel study-card">
                    <span className="study-count">{dueList.length}</span>
                    <strong>Révision espacée</strong>
                    <p>Boîtes de Leitner : une question réussie revient après {LEITNER_INTERVAL_DAYS.slice(1).join(", ")} jours.</p>
                    <ol className="leitner-boxes" aria-label="Questions par boîte">{boxes.map((count, index) => <li key={index}><span>Boîte {index + 1}</span><strong>{count}</strong></li>)}</ol>
                    <button className="secondary-button" onClick={() => startFromIds("leitner", dueList)} disabled={!dueList.length}><RotateCcw size={16} />{dueList.length ? `Réviser ${dueList.length} question${dueList.length > 1 ? "s" : ""} dues` : "Rien à réviser aujourd’hui"}</button>
                  </div>
                  <div className="glass-panel study-card">
                    <span className="study-count">{new Set([...dueList, ...bookmarkList, ...mistakeList]).size}</span>
                    <strong>Cartes mémoire</strong>
                    <p>Question au recto, réponse et explication au verso. Sans chrono.</p>
                    <button className="primary-button compact" onClick={openFlashcards} disabled={!dueList.length && !bookmarkList.length && !mistakeList.length}><Layers size={16} />Ouvrir les cartes</button>
                  </div>
                </div>
                <div className="glass-panel bank-card">
                  <h2>Banque de questions</h2>
                  <p>{questionBank.length} questions disponibles ({baseBank.source === "remote" ? "chargées en ligne" : baseBank.source === "cache" ? "copie gardée hors ligne" : "questions intégrées"}{packs.length ? ` + ${packs.reduce((sum, pack) => sum + pack.questions.length, 0)} importées` : ""}).</p>
                  <ul className="bank-counts">{categories.map((category) => <li key={category.id}><span>{category.name}</span><strong>{questionCountLabel(category.questionCount)}</strong></li>)}</ul>
                  <ImportPack packs={packs} onAdd={(pack) => setPacks((current) => [...current, pack])} onRemove={(id) => setPacks((current) => current.filter((pack) => pack.id !== id))} />
                </div>
              </>
            )}
          </motion.section>
        )}

        {view === "leaderboard" && (
          <motion.section key="leaderboard" className="data-layout" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <div className="data-heading">
              <div><p className="eyebrow"><Users size={14} /> {offline ? "Classement de cet appareil" : "Classement en direct"}</p><h1>Classement</h1><p>{offline ? "Les séries jouées sur cet appareil, de la plus précise à la plus rapide." : "Les sessions les plus rapides et les plus précises apparaissent en premier. Les nouveaux scores s’affichent en direct."}</p></div>
              <div className="live-indicator"><span className="status-dot" />{offline ? "Hors ligne" : dataStatus === "loading" ? "Connexion" : "Synchronisé"}</div>
            </div>
            {offline && <div className="offline-note glass-panel" role="status"><WifiOff size={18} /><span><strong>Mode hors ligne</strong>{isSupabaseReady ? "Le classement en ligne ne répond pas. Ce classement local est construit avec l’historique de cet appareil." : "Aucun classement en ligne n’est configuré. Ce classement local est construit avec l’historique de cet appareil."}</span>{isSupabaseReady && <button className="secondary-button compact" onClick={() => void loadRemoteData()}>Réessayer la connexion</button>}</div>}
            <div className="leader-filters" role="group" aria-label="Filtres du classement">
              <label><span>Catégorie</span><select value={leaderFilter.categoryId} onChange={(event) => setLeaderFilter((current) => ({ ...current, categoryId: event.target.value }))}><option value={NO_CATEGORY_FILTER}>Toutes</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}<option value={ALL_CATEGORIES}>Séries mélangées</option></select></label>
              <label><span>Niveau</span><select value={leaderFilter.difficulty} onChange={(event) => setLeaderFilter((current) => ({ ...current, difficulty: event.target.value as LeaderboardFilter["difficulty"] }))}><option value="all">Tous</option>{DIFFICULTIES.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
              <div className="segmented" role="radiogroup" aria-label="Période">
                <button type="button" role="radio" aria-checked={leaderFilter.period === "week"} className={leaderFilter.period === "week" ? "is-on" : ""} onClick={() => setLeaderFilter((current) => ({ ...current, period: "week" }))}>Cette semaine</button>
                <button type="button" role="radio" aria-checked={leaderFilter.period === "all"} className={leaderFilter.period === "all" ? "is-on" : ""} onClick={() => setLeaderFilter((current) => ({ ...current, period: "all" }))}>Tout</button>
              </div>
            </div>
            {(offline || dataStatus === "ready") && rankedRecords.length > 0 && <Podium records={rankedRecords.slice(0, 3)} categoryName={categoryName} />}
            <div className="leaderboard-panel glass-panel">
              {!offline && dataStatus === "loading" ? <div className="empty-state"><Activity className="loading-glyph" size={26} /><strong>Synchronisation des derniers scores…</strong><span>Chargement des résultats actuels.</span></div>
                : rankedRecords.length === 0 ? <div className="empty-state"><Trophy size={26} /><strong>{leaderboardSource.length ? "Aucun score pour ces filtres." : "Le classement attend son premier score."}</strong><span>{leaderboardSource.length ? "Changez la catégorie, le niveau ou la période." : "Terminez une série ciblée pour établir la première place."}</span></div>
                : <ol className="leader-list" aria-label="Meilleurs scores">{rankedRecords.slice(0, 10).map((record, index) => {
                  const category = categoryForId(record.categoryId);
                  const percent = percentageFor(record.score, record.total);
                  return <motion.li className={`leader-row ${record.playerName === playerName ? "leader-self" : ""}`} key={record.id} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: index * 0.05 }}>
                    <span className="rank" aria-label={`Rang ${index + 1}`}>{index < 3 ? <Medal size={18} /> : (index + 1).toString().padStart(2, "0")}</span>
                    <span className={`row-topic ${category.accent}`}>{categoryName(record.categoryId)}{record.difficulty ? ` · ${record.difficulty}` : ""}</span>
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
              <div><p className="eyebrow"><History size={14} /> Progression personnelle</p><h1>Votre historique de scores</h1><p>Chaque série terminée est conservée sur cet appareil pour rendre vos progrès visibles.</p></div>
              <button className="primary-button compact" onClick={() => goTo("setup")}><Play size={16} />Démarrer une série</button>
            </div>
            <div className="history-tools" role="group" aria-label="Exporter, importer ou effacer l’historique">
              <button className="secondary-button compact" onClick={exportJson} disabled={!history.length}><Download size={15} />Exporter (JSON)</button>
              <button className="secondary-button compact" onClick={exportCsv} disabled={!history.length}><Download size={15} />Exporter (CSV)</button>
              <input ref={importInput} type="file" accept="application/json,.json" hidden tabIndex={-1} onChange={(event) => void importFile(event.target.files?.[0])} />
              <button className="secondary-button compact" onClick={() => importInput.current?.click()}><Upload size={15} />Importer</button>
              <button className="secondary-button compact danger" onClick={() => setConfirmClear(true)} disabled={!history.length && !Object.keys(study.mistakes).length}><Trash2 size={15} />Effacer l’historique</button>
            </div>
            <div className="history-grid">
              <div className="history-aside">
                <div className="personal-best glass-panel">
                  <span className="mini-label">Meilleur score</span>
                  <strong>{personalBest ? <AnimatedCounter value={percentageFor(personalBest.score, personalBest.total)} suffix="%" /> : "—"}</strong>
                  <p>{personalBest ? `${categoryName(personalBest.categoryId)} · ${formatDuration(personalBest.durationSeconds)}` : "Terminez une série pour établir votre référence."}</p>
                </div>
                {history.length > 0 && (
                  <div className="trend-card glass-panel">
                    <div className="trend-head"><span className="mini-label">Tendance récente</span><span className="trend-delta">{history.length} série{history.length > 1 ? "s" : ""} · moyenne <AnimatedCounter value={averageAccuracy} suffix=" %" /></span></div>
                    <ScoreSparkline values={trendValues} label={`Précision des ${trendValues.length} dernières séries : ${trendValues.join(" %, ")} %`} />
                  </div>
                )}
              </div>
              <div className="history-panel glass-panel">
                {history.length === 0 ? <div className="empty-state"><Activity size={26} /><strong>Votre premier résultat apparaîtra ici.</strong><span>Choisissez une catégorie et démarrez une série ciblée.</span></div>
                  : history.slice(0, 50).map((record, index) => <motion.div className="history-row" key={record.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(index, 8) * 0.04 }}><span className={`row-topic ${categoryForId(record.categoryId).accent}`}>{categoryName(record.categoryId)}</span><div><strong>{percentageFor(record.score, record.total)}% de précision</strong><small>{new Date(record.createdAt).toLocaleDateString("fr-FR", { month: "short", day: "numeric" })} · {formatDuration(record.durationSeconds)}{record.difficulty ? ` · ${record.difficulty}` : ""}{record.mode && record.mode !== "standard" ? ` · ${MODE_LABELS[record.mode]}` : ""}</small></div><span className={`history-grade grade-${gradeForScore(record.score, record.total).tone}`}>{gradeForScore(record.score, record.total).label}</span></motion.div>)}
              </div>
            </div>
            <h2 className="section-title">Statistiques</h2>
            <StatsPanel records={history} categoryName={categoryName} confidence={study.confidence} streak={streakDays} bestStreak={bestStreak} earned={earned} />
          </motion.section>
        )}
      </AnimatePresence>
      <footer className="site-footer"><span><strong>F93</strong> Quiz · révision clinique ciblée</span><span>Vos données de révision restent sur cet appareil. <button type="button" className="inline-link" onClick={() => setShortcutsOpen(true)}>Raccourcis clavier</button></span></footer>

      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} settings={settings} onChange={updateSettings} onShowShortcuts={() => setShortcutsOpen(true)} />
      <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <ReportDialog question={reportQuestion} categoryName={reportQuestion ? categoryName(reportQuestion.categoryId) : undefined} onClose={() => setReportQuestion(null)} />
      <Modal open={confirmClear} onClose={() => setConfirmClear(false)} title="Effacer l’historique ?" footer={<><button type="button" className="secondary-button compact" onClick={() => setConfirmClear(false)}>Annuler</button><button type="button" className="primary-button compact danger" onClick={clearAll}><Trash2 size={15} />Effacer</button></>}>
        <p className="modal-note">Les {history.length} série{history.length > 1 ? "s" : ""} enregistrée{history.length > 1 ? "s" : ""} sur cet appareil seront supprimées. Pensez à exporter d’abord si vous voulez les garder. Les scores déjà publiés au classement en ligne ne sont pas touchés.</p>
        <label className="check-row"><input type="checkbox" checked={clearStudyToo} onChange={(event) => setClearStudyToo(event.target.checked)} /><span>Effacer aussi mes erreurs, « À revoir », la révision espacée, l’objectif du jour et les badges</span></label>
      </Modal>
    </main>
  );
}
