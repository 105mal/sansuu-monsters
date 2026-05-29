import { createContext, useContext, useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  POKEDEX_REGIONS,
  TYPE_LABELS,
  TYPE_META,
  formatPokemonTypes,
  getPokemonById,
  getPokemonByRegion,
  getRandomRewardPokemon,
  getRandomSpecialGachaPokemon,
  getRegionById,
  getRewardPokemonPool,
  getSpecialGachaPools,
} from "./data/pokemon";
import { CURRENT_NOTICE_VERSION, latestNoticeItems, updateNoticeEntries } from "./data/updateNotices";
import { COURSE_LABELS, getCourseProgress, getUnlockMessage } from "./lib/courses";
import {
  addPokemonReward,
  addSpecialPokemonReward,
  applyPerfectExamClear,
  evolvePokemonCard,
  getCandyAmount,
  getInitialGameData,
  getRemainingClearsToLevelUp,
  isInitialSetupComplete,
  loadGameData,
  normalizeExamSecondsPerQuestion,
  resetAllGameData,
  resetCollectionData,
  resetDailyExamState,
  resetLearningProgress,
  saveGameData,
  upgradePokemonCardLevel,
} from "./lib/gameData";
import { getTodayKey } from "./lib/date";
import {
  canEvolve,
  canLevelUpCard,
  canUseAnyGrowthOption,
  canUseEvolutionOption,
  CARD_LEVEL_MAX,
  getCardLevel,
  getCardLevelCandyCost,
  getCandyCountForEvolution,
  getCandyCountForPokemon,
  getEvolutionOptions,
  isGrowthTargetOwned,
  usesRainbowCandyForCardLevel,
} from "./lib/pokedex";
import { makeProblemSet } from "./lib/problems";
import { isSeType, playSe, type SeType } from "./lib/sound";
import type {
  GameData,
  CourseProgress,
  LearningCourseId,
  MathProblem,
  PlayMode,
  PlayStage,
  PokemonData,
  PokemonRegionId,
  PokemonType,
  SessionResult,
  SoundSettings,
} from "./types";

type SansuuDebugTools = {
  reset: () => void;
  unlockAdditionBeginner: () => void;
  masterAdditionBeginner: () => void;
  unlockAdditionNormal: () => void;
  unlockSubtractionNormal: () => void;
  resetDailyState: () => void;
  addEvolutionTestData: () => void;
  previewKiraLevelUp: (oldLevel?: number, newLevel?: number) => void;
  previewKiraCard: (level?: number) => void;
  previewPokemonDetail: (pokemonId?: number, shinyLevel?: number) => void;
  previewRewardPokemon: (pokemonId?: number, options?: { duplicate?: boolean; candyAmount?: number }) => void;
  grantPokemonCandy: (pokemonId?: number, amount?: number) => void;
  setTypeCandy: (type?: PokemonType, amount?: number) => void;
  addRainbowShards: (amount?: number) => void;
  setRainbowShards: (amount?: number) => void;
  addRainbowCandy: (amount?: number) => void;
  setRainbowCandy: (amount?: number) => void;
  getPokedexActionFilterSummary: () => PokedexActionFilterSummary;
  getSpecialCollectionSummary: () => SpecialCollectionSummary;
  listSpecialGachaPool: () => {
    legendary: { count: number; samples: Array<{ id: number; nameJa: string; primaryType: PokemonType }> };
    mythical: { count: number; samples: Array<{ id: number; nameJa: string; primaryType: PokemonType }> };
  };
  previewSpecialGachaDraw: () => { category: "legendary" | "mythical"; pokemonId: number; nameJa: string } | null;
  previewSpecialGachaAnimation: () => void;
  previewSe: (type: string) => boolean;
  setSeEnabled: (enabled: boolean) => void;
  previewHomePokemon: () => void;
  listRewardPokemonPool: () => Array<{ id: number; nameJa: string; types: string; primaryType: PokemonType }>;
  listRewardPokemonPoolSummary: () => Array<{
    pokemonId: number;
    nameJa: string;
    primaryType: PokemonType;
    typesText: string;
    evolvesFromId?: number;
    evolutionTargetIds: number[];
    isBaseRewardPokemon: boolean;
    isDefaultForm: boolean;
    hasAlternateForms: boolean;
    isLegendary: boolean;
    isMythical: boolean;
  }>;
  listEvolutionOptions: (pokemonId?: number) => Array<{
    toPokemonId: number;
    nameJa: string;
    candyType: PokemonType;
    candyCost: number;
    alreadyOwned: boolean;
    available: boolean;
    disabledReason: "available" | "alreadyOwned" | "notEnoughCandy";
  }>;
};

type PokedexActionFilter = "all" | "owned" | "canKiraUpgrade" | "canEvolve";

type PokedexActionFilterSummary = {
  total: number;
  owned: number;
  canKiraUpgrade: number;
  canEvolve: number;
};

const POKEDEX_ACTION_FILTERS: Array<{ id: PokedexActionFilter; label: string }> = [
  { id: "all", label: "すべて" },
  { id: "owned", label: "もっている" },
  { id: "canKiraUpgrade", label: "キラにできる" },
  { id: "canEvolve", label: "しんかできる" },
];

const PUBLIC_CANDY_TYPES: PokemonType[] = ["fire", "grass", "water", "light", "dark"];

function getCandyDisplayLabel(type: PokemonType): string {
  return type === "special" ? "にじ" : TYPE_LABELS[type];
}

declare global {
  interface Window {
    __sansuuDebug?: SansuuDebugTools;
    webkitAudioContext?: typeof AudioContext;
  }
}

const SoundSettingsContext = createContext<SoundSettings>({
  seEnabled: true,
  bgmEnabled: false,
});

type Screen =
  | "initialSetup"
  | "home"
  | "learnSelect"
  | "additionCourseSelect"
  | "subtractionCourseSelect"
  | "comingSoon"
  | "makeTargetMenu"
  | "practiceStage"
  | "examIntro"
  | "play"
  | "practiceStopConfirm"
  | "practiceStopped"
  | "answer"
  | "result"
  | "reward"
  | "afterReward"
  | "pokedex"
  | "pokedexActionFilter"
  | "pokedexRegion"
  | "pokemonDetail"
  | "evolutionSelect"
  | "evolutionConfirm"
  | "evolutionResult"
  | "shinyConfirm"
  | "shinyResult"
  | "kiraCardPreview"
  | "tickets"
  | "ticketConfirm"
  | "gacha"
  | "gachaReveal"
  | "gachaResult"
  | "notices"
  | "parentPass"
  | "parentHome"
  | "rewardSettings"
  | "examSettings"
  | "passwordSettings"
  | "dataReset"
  | "dataResetConfirm"
  | "examLocked"
  | "master";

type Session = {
  mode: PlayMode;
  courseId: LearningCourseId;
  stage: PlayStage;
  problems: MathProblem[];
  currentIndex: number;
  answers: boolean[];
  activeAnswerCount: number;
  questionStartedAt: number;
  remainingSeconds: number;
};

type AnswerState = {
  problem: MathProblem;
  selectedAnswer: number | null;
  isCorrect: boolean;
};

type PracticeStopSummary = {
  courseId: LearningCourseId;
  stage: PlayStage;
  completedCount: number;
  total: number;
};

type RewardState = {
  pokemon: PokemonData;
  candyAmount: number;
  isFirstCatch: boolean;
};

type SpecialGachaResultState = {
  pokemon: PokemonData;
  isFirstCatch: boolean;
  rainbowCandyEarned: number;
};

type SpecialCollectionSummary = {
  totalSpecialCount: number;
  ownedSpecialCount: number;
  legendaryTotal: number;
  mythicalTotal: number;
  legendaryOwned: number;
  mythicalOwned: number;
  rainbowCandy: number;
};

type EvolutionResultState = {
  fromName: string;
  fromPokemonId: number;
  toName: string;
  toPokemonId: number;
};

type ShinyResultState = {
  pokemonName: string;
  pokemonId: number;
  previousLevel: number;
  level: number;
  previewKey?: string;
};

type KiraCardPreviewState = {
  pokemonId: number;
  level: number;
  previewKey: string;
};

type ResetKind = "daily" | "learning" | "collection" | "all";

const resetOptionText: Record<ResetKind, { title: string; description: string }> = {
  daily: {
    title: "今日の本番状態だけリセット",
    description: "今日のチケット発行済み、本番終了状態をリセットします。学習レベル、モンスターずかん、アメ、チケットは残ります。",
  },
  learning: {
    title: "学習進捗をリセット",
    description: "各コースのレベル、マスター状態、解放状態を初期状態に戻します。モンスターずかん、アメ、チケットは残ります。",
  },
  collection: {
    title: "モンスターずかん・アメ・チケットをリセット",
    description: "所持モンスター、最近ゲット、タイプ別アメ、チケット、カードレベル、進化済み登録を初期状態に戻します。",
  },
  all: {
    title: "すべて初期状態に戻す",
    description: "パスワード、ごほうび設定、本番時間設定も含めて初期化します。次回は初回設定画面から始まります。",
  },
};

const rewardPresets = ["アイス1こ", "シール1まい", "ガチャガチャ1回", "モンスターカード1パック"];
const numberButtons = Array.from({ length: 11 }, (_, index) => index);
const extendedNumberButtons = Array.from({ length: 10 }, (_, index) => index + 11);

function clampKiraLevel(value: unknown): number {
  const numericValue = typeof value === "number" && Number.isFinite(value) ? value : 0;
  return Math.max(0, Math.min(CARD_LEVEL_MAX, Math.round(numericValue)));
}

function makePreviewKey(): string {
  return `${Date.now()}-${Math.random()}`;
}

function getRainbowShardsForResult(correctCount: number): number {
  if (correctCount >= 5) return 3;
  if (correctCount >= 4) return 2;
  if (correctCount >= 3) return 1;
  return 0;
}

function normalizeDebugCount(value: unknown): number {
  const numericValue = typeof value === "number" && Number.isFinite(value) ? value : 0;
  return Math.max(0, Math.round(numericValue));
}

function getSpecialPokemonLabel(pokemon: PokemonData): "スペシャル" | null {
  if (pokemon.isLegendary || pokemon.isMythical) return "スペシャル";
  return null;
}

function getCardLevelCandyLabel(pokemon: PokemonData): string {
  return usesRainbowCandyForCardLevel(pokemon) ? "にじのアメ" : `${TYPE_LABELS[pokemon.primaryType]}のアメ`;
}

function getAllPokedexPokemon(): PokemonData[] {
  return POKEDEX_REGIONS.flatMap((region) => getPokemonByRegion(region.id));
}

function getPokedexActionFilterSummary(data: GameData): PokedexActionFilterSummary {
  const pokemonList = getAllPokedexPokemon();
  return {
    total: pokemonList.length,
    owned: pokemonList.filter((pokemon) => data.pokemonCards[String(pokemon.id)]?.owned).length,
    canKiraUpgrade: pokemonList.filter((pokemon) => canLevelUpCard(pokemon, data)).length,
    canEvolve: pokemonList.filter((pokemon) => canEvolve(pokemon, data)).length,
  };
}

function getSpecialCollectionSummary(data: GameData): SpecialCollectionSummary {
  const pools = getSpecialGachaPools();
  const countOwned = (pokemon: PokemonData) => (data.pokemonCards[String(pokemon.id)]?.owned ? 1 : 0);
  const legendaryOwned = pools.legendary.reduce((count, pokemon) => count + countOwned(pokemon), 0);
  const mythicalOwned = pools.mythical.reduce((count, pokemon) => count + countOwned(pokemon), 0);

  return {
    totalSpecialCount: pools.legendary.length + pools.mythical.length,
    ownedSpecialCount: legendaryOwned + mythicalOwned,
    legendaryTotal: pools.legendary.length,
    mythicalTotal: pools.mythical.length,
    legendaryOwned,
    mythicalOwned,
    rainbowCandy: data.rainbowCandy,
  };
}

function App() {
  const [gameData, setGameData] = useState<GameData>(() => loadGameData());
  const [screen, setScreen] = useState<Screen>(() => (isInitialSetupComplete(gameData) ? "home" : "initialSetup"));
  const [session, setSession] = useState<Session | null>(null);
  const [answerState, setAnswerState] = useState<AnswerState | null>(null);
  const [practiceStopSummary, setPracticeStopSummary] = useState<PracticeStopSummary | null>(null);
  const [result, setResult] = useState<SessionResult | null>(null);
  const [rewardState, setRewardState] = useState<RewardState | null>(null);
  const [specialGachaResult, setSpecialGachaResult] = useState<SpecialGachaResultState | null>(null);
  const [gachaError, setGachaError] = useState<string | null>(null);
  const [evolutionResult, setEvolutionResult] = useState<EvolutionResultState | null>(null);
  const [shinyResult, setShinyResult] = useState<ShinyResultState | null>(null);
  const [kiraCardPreview, setKiraCardPreview] = useState<KiraCardPreviewState | null>(null);
  const [selectedPokemonId, setSelectedPokemonId] = useState<number | null>(null);
  const [selectedEvolutionTargetId, setSelectedEvolutionTargetId] = useState<number | null>(null);
  const [selectedRegionId, setSelectedRegionId] = useState<PokemonRegionId>("kanto");
  const [selectedPokedexActionFilter, setSelectedPokedexActionFilter] = useState<Exclude<PokedexActionFilter, "all">>("owned");
  const [pokemonDetailBackScreen, setPokemonDetailBackScreen] = useState<"pokedex" | "pokedexActionFilter" | "pokedexRegion" | "afterReward">("pokedexRegion");
  const [selectedTicket, setSelectedTicket] = useState<string | null>(null);
  const [selectedResetKind, setSelectedResetKind] = useState<ResetKind | null>(null);
  const [passcodeInput, setPasscodeInput] = useState("");
  const [lockedCourseMessage, setLockedCourseMessage] = useState<string | null>(null);
  const [activeCourseId, setActiveCourseId] = useState<LearningCourseId>("make-number");
  const [isSoundPopoverOpen, setIsSoundPopoverOpen] = useState(false);
  const specialGachaBusyRef = useRef(false);

  const progress = gameData.courseProgress[activeCourseId];
  const examLocked =
    gameData.dailyState.ticketIssuedToday ||
    gameData.dailyState.leveledUpToday ||
    gameData.dailyState.examLockedForToday;
  const remainingClears = getRemainingClearsToLevelUp(gameData, activeCourseId);

  function commit(nextData: GameData) {
    setGameData(nextData);
    saveGameData(nextData);
  }

  function getPracticePauseKey(courseId: LearningCourseId, stage: PlayStage) {
    return `${courseId}:${stage}`;
  }

  function savePausedPractice(data: GameData, practiceSession: Session): GameData {
    const safeProblems = practiceSession.problems.slice(0, practiceSession.problems.length);
    const safeAnswers = practiceSession.answers.slice(0, safeProblems.length);
    const pauseKey = getPracticePauseKey(practiceSession.courseId, practiceSession.stage);

    return {
      ...data,
      pausedPracticeSessions: {
        ...data.pausedPracticeSessions,
        [pauseKey]: {
          mode: "practice",
          courseId: practiceSession.courseId,
          stage: practiceSession.stage,
          problems: safeProblems,
          answers: safeAnswers,
          savedAt: new Date().toISOString(),
        },
      },
    };
  }

  function clearPausedPractice(data: GameData, courseId: LearningCourseId, stage: PlayStage): GameData {
    const pauseKey = getPracticePauseKey(courseId, stage);
    if (!data.pausedPracticeSessions[pauseKey]) return data;
    const { [pauseKey]: _cleared, ...remainingSessions } = data.pausedPracticeSessions;
    return {
      ...data,
      pausedPracticeSessions: remainingSessions,
    };
  }

  function clearPlayState() {
    setSession(null);
    setAnswerState(null);
    setPracticeStopSummary(null);
    setResult(null);
    setRewardState(null);
    setSpecialGachaResult(null);
    setGachaError(null);
    specialGachaBusyRef.current = false;
    setEvolutionResult(null);
    setShinyResult(null);
    setKiraCardPreview(null);
    setSelectedPokemonId(null);
    setSelectedEvolutionTargetId(null);
    setSelectedTicket(null);
    setSelectedResetKind(null);
    setPasscodeInput("");
    setLockedCourseMessage(null);
    setIsSoundPopoverOpen(false);
  }

  function goHome() {
    clearPlayState();
    setActiveCourseId("make-number");
    setScreen("home");
  }

  function openNotices() {
    if (gameData.lastSeenNoticeVersion !== CURRENT_NOTICE_VERSION) {
      commit({
        ...gameData,
        lastSeenNoticeVersion: CURRENT_NOTICE_VERSION,
      });
    }
    setScreen("notices");
  }

  function openCourseMenu(courseId: LearningCourseId) {
    setActiveCourseId(courseId);
    setLockedCourseMessage(null);
    setScreen("makeTargetMenu");
  }

  function getExamStageForCourse(courseId: LearningCourseId): PlayStage {
    if (courseId === "addition-beginner") return "additionBeginner";
    if (courseId === "addition-normal") return "additionNormal";
    if (courseId === "subtraction-beginner") return "subtractionBeginner";
    if (courseId === "subtraction-intermediate") return "subtractionNormal";
    return "target5to10";
  }

  function startPracticeForActiveCourse() {
    if (activeCourseId === "addition-beginner") {
      startSession("practice", "additionBeginner", "addition-beginner");
      return;
    }
    if (activeCourseId === "addition-normal") {
      startSession("practice", "additionNormal", "addition-normal");
      return;
    }
    if (activeCourseId === "subtraction-beginner") {
      startSession("practice", "subtractionBeginner", "subtraction-beginner");
      return;
    }
    if (activeCourseId === "subtraction-intermediate") {
      startSession("practice", "subtractionNormal", "subtraction-intermediate");
      return;
    }
    setScreen("practiceStage");
  }

  function startSession(mode: PlayMode, stage: PlayStage, courseId: LearningCourseId = activeCourseId) {
    const examSecondsPerQuestion = gameData.parentSettings.examSecondsPerQuestion;
    const pauseKey = getPracticePauseKey(courseId, stage);
    const pausedPractice = mode === "practice" ? gameData.pausedPracticeSessions[pauseKey] : undefined;
    if (pausedPractice && pausedPractice.answers.length < pausedPractice.problems.length) {
      setSession({
        mode,
        courseId,
        stage,
        problems: pausedPractice.problems,
        currentIndex: pausedPractice.answers.length,
        answers: pausedPractice.answers,
        activeAnswerCount: pausedPractice.answers.length,
        questionStartedAt: Date.now(),
        remainingSeconds: examSecondsPerQuestion,
      });
      setAnswerState(null);
      setResult(null);
      setRewardState(null);
      setScreen("play");
      return;
    }
    if (mode === "practice" && pausedPractice) {
      commit(clearPausedPractice(gameData, courseId, stage));
    }

    setSession({
      mode,
      courseId,
      stage,
      problems: makeProblemSet(stage),
      currentIndex: 0,
      answers: [],
      activeAnswerCount: 0,
      questionStartedAt: Date.now(),
      remainingSeconds: examSecondsPerQuestion,
    });
    setAnswerState(null);
    setResult(null);
    setRewardState(null);
    setScreen("play");
  }

  function finishSession(finalSession: Session) {
    const correctCount = finalSession.answers.filter(Boolean).length;
    const wasPerfect = correctCount === finalSession.problems.length;
    const completedNormally = finalSession.answers.length >= finalSession.problems.length;
    const rewardEligible =
      completedNormally && (finalSession.mode === "practice" || finalSession.activeAnswerCount > 0);
    const rainbowShardsEarned =
      finalSession.mode === "exam" && rewardEligible ? getRainbowShardsForResult(correctCount) : 0;
    let nextData = gameData;
    let leveledUp = false;
    let ticketIssued = false;
    let reachedMaster = gameData.courseProgress[finalSession.courseId].mastered;
    let unlockedCourseIds: SessionResult["unlockedCourseIds"] = [];

    if (finalSession.mode === "exam" && wasPerfect && rewardEligible) {
      const update = applyPerfectExamClear(gameData, finalSession.courseId);
      nextData = update.data;
      leveledUp = update.leveledUp;
      ticketIssued = update.ticketIssued;
      reachedMaster = update.reachedMaster;
      unlockedCourseIds = update.unlockedCourseIds;
      commit(nextData);
    }

    if (finalSession.mode === "practice") {
      nextData = clearPausedPractice(nextData, finalSession.courseId, finalSession.stage);
      commit(nextData);
    }

    if (rainbowShardsEarned > 0) {
      nextData = {
        ...nextData,
        rainbowShards: nextData.rainbowShards + rainbowShardsEarned,
      };
      commit(nextData);
    }

    setGameData(nextData);
    setResult({
      courseId: finalSession.courseId,
      stage: finalSession.stage,
      mode: finalSession.mode,
      correctCount,
      total: finalSession.problems.length,
      wasPerfect,
      leveledUp,
      ticketIssued,
      reachedMaster,
      unlockedCourseIds,
      activeAnswerCount: finalSession.activeAnswerCount,
      rewardEligible,
      noRewardReason: !rewardEligible && finalSession.mode === "exam" ? "noActiveAnswer" : undefined,
      rainbowShardsEarned,
    });
    setScreen("result");
  }

  function answerProblem(selectedAnswer: number | null) {
    if (!session || screen !== "play") return;
    const problem = session.problems[session.currentIndex];
    const isCorrect = selectedAnswer === problem.answer;
    if (selectedAnswer !== null) {
      playSe(isCorrect ? "correct" : "wrong", gameData.soundSettings);
    }
    const nextSession = {
      ...session,
      answers: [...session.answers, isCorrect],
      activeAnswerCount: session.activeAnswerCount + (selectedAnswer === null ? 0 : 1),
    };
    setSession(nextSession);
    setAnswerState({ problem, selectedAnswer, isCorrect });
    setScreen("answer");
  }

  function goNextAfterAnswer() {
    if (!session) return;
    if (session.currentIndex >= session.problems.length - 1) {
      finishSession(session);
      return;
    }

    setSession({
      ...session,
      currentIndex: session.currentIndex + 1,
      questionStartedAt: Date.now(),
      remainingSeconds: gameData.parentSettings.examSecondsPerQuestion,
    });
    setAnswerState(null);
    setScreen("play");
  }

  function requestPracticeStop() {
    if (!session || session.mode !== "practice") return;
    setScreen("practiceStopConfirm");
  }

  function continuePractice() {
    if (!session) return;
    setScreen("play");
  }

  function quitExamEarly() {
    if (!session || session.mode !== "exam") return;
    setResult({
      courseId: session.courseId,
      stage: session.stage,
      mode: session.mode,
      correctCount: session.answers.filter(Boolean).length,
      total: session.problems.length,
      wasPerfect: false,
      leveledUp: false,
      ticketIssued: false,
      reachedMaster: gameData.courseProgress[session.courseId].mastered,
      unlockedCourseIds: [],
      activeAnswerCount: session.activeAnswerCount,
      rewardEligible: false,
      noRewardReason: "quitEarly",
      rainbowShardsEarned: 0,
    });
    setSession(null);
    setAnswerState(null);
    setScreen("result");
  }

  function stopPracticeHere() {
    if (!session || session.mode !== "practice") return;
    const summary = {
      courseId: session.courseId,
      stage: session.stage,
      completedCount: session.answers.length,
      total: session.problems.length,
    };
    commit(savePausedPractice(gameData, session));
    setPracticeStopSummary(summary);
    setActiveCourseId(session.courseId);
    setSession(null);
    setAnswerState(null);
    setScreen("practiceStopped");
  }

  function returnFromPracticeStop() {
    if (!practiceStopSummary) {
      goHome();
      return;
    }
    setActiveCourseId(practiceStopSummary.courseId);
    setPracticeStopSummary(null);
    setScreen(practiceStopSummary.courseId === "make-number" ? "practiceStage" : "makeTargetMenu");
  }

  function getDebugPlayableData(baseData = gameData): GameData {
    return {
      ...baseData,
      hasCompletedInitialSetup: true,
      parentSettings: {
        ...baseData.parentSettings,
        passcode: /^\d{4}$/.test(baseData.parentSettings.passcode) ? baseData.parentSettings.passcode : "0000",
        rewardText: baseData.parentSettings.rewardText || "アイス1こ",
        selectedRewardPreset: baseData.parentSettings.selectedRewardPreset || "アイス1こ",
        examSecondsPerQuestion: normalizeExamSecondsPerQuestion(baseData.parentSettings.examSecondsPerQuestion),
      },
    };
  }

  function applyDebugData(nextData: GameData, nextScreen: Screen = "learnSelect") {
    commit(nextData);
    clearPlayState();
    setActiveCourseId("make-number");
    setScreen(nextScreen);
  }

  function syncLegacyMakeNumber(data: GameData): GameData {
    const makeNumber = data.courseProgress["make-number"];
    return {
      ...data,
      learningProgress: {
        makeTargetNumber: {
          currentLevel: makeNumber.level,
          maxLevel: makeNumber.maxLevel,
          perfectClearsTowardNextLevel: makeNumber.perfectClearsTowardNextLevel,
          isMastered: makeNumber.mastered,
        },
      },
    };
  }

  useEffect(() => {
    const isLocalDebugHost = ["localhost", "127.0.0.1", "0.0.0.0"].includes(window.location.hostname);
    if (!import.meta.env.DEV && !isLocalDebugHost) return;

    window.__sansuuDebug = {
      reset: () => {
        const nextData = getInitialGameData();
        commit(nextData);
        clearPlayState();
        setActiveCourseId("make-number");
        setScreen("initialSetup");
      },
      unlockAdditionBeginner: () => {
        const baseData = getDebugPlayableData();
        const nextData = syncLegacyMakeNumber({
          ...baseData,
          courseProgress: {
            ...baseData.courseProgress,
            "make-number": {
              ...baseData.courseProgress["make-number"],
              level: 20,
              perfectClearsTowardNextLevel: 0,
              unlocked: true,
              mastered: true,
            },
            "addition-beginner": {
              ...baseData.courseProgress["addition-beginner"],
              level: 1,
              perfectClearsTowardNextLevel: 0,
              unlocked: true,
              mastered: false,
            },
          },
        });
        applyDebugData(nextData);
      },
      masterAdditionBeginner: () => {
        const baseData = getDebugPlayableData();
        const nextData = syncLegacyMakeNumber({
          ...baseData,
          courseProgress: {
            ...baseData.courseProgress,
            "make-number": {
              ...baseData.courseProgress["make-number"],
              level: 20,
              perfectClearsTowardNextLevel: 0,
              unlocked: true,
              mastered: true,
            },
            "addition-beginner": {
              ...baseData.courseProgress["addition-beginner"],
              level: 20,
              perfectClearsTowardNextLevel: 0,
              unlocked: true,
              mastered: true,
            },
            "addition-normal": {
              ...baseData.courseProgress["addition-normal"],
              unlocked: true,
            },
            "subtraction-beginner": {
              ...baseData.courseProgress["subtraction-beginner"],
              unlocked: true,
            },
          },
        });
        applyDebugData(nextData);
      },
      unlockAdditionNormal: () => {
        const baseData = getDebugPlayableData();
        const nextData = syncLegacyMakeNumber({
          ...baseData,
          courseProgress: {
            ...baseData.courseProgress,
            "make-number": {
              ...baseData.courseProgress["make-number"],
              level: 20,
              perfectClearsTowardNextLevel: 0,
              unlocked: true,
              mastered: true,
            },
            "addition-beginner": {
              ...baseData.courseProgress["addition-beginner"],
              level: 20,
              perfectClearsTowardNextLevel: 0,
              unlocked: true,
              mastered: true,
            },
            "addition-normal": {
              ...baseData.courseProgress["addition-normal"],
              level: 1,
              perfectClearsTowardNextLevel: 0,
              unlocked: true,
              mastered: false,
            },
            "subtraction-beginner": {
              ...baseData.courseProgress["subtraction-beginner"],
              unlocked: true,
            },
          },
        });
        applyDebugData(nextData);
      },
      unlockSubtractionNormal: () => {
        const baseData = getDebugPlayableData();
        const nextData = syncLegacyMakeNumber({
          ...baseData,
          courseProgress: {
            ...baseData.courseProgress,
            "make-number": {
              ...baseData.courseProgress["make-number"],
              level: 20,
              perfectClearsTowardNextLevel: 0,
              unlocked: true,
              mastered: true,
            },
            "addition-beginner": {
              ...baseData.courseProgress["addition-beginner"],
              level: 20,
              perfectClearsTowardNextLevel: 0,
              unlocked: true,
              mastered: true,
            },
            "subtraction-beginner": {
              ...baseData.courseProgress["subtraction-beginner"],
              level: 20,
              perfectClearsTowardNextLevel: 0,
              unlocked: true,
              mastered: true,
            },
            "subtraction-intermediate": {
              ...baseData.courseProgress["subtraction-intermediate"],
              level: 1,
              perfectClearsTowardNextLevel: 0,
              unlocked: true,
              mastered: false,
            },
          },
        });
        applyDebugData(nextData, "subtractionCourseSelect");
      },
      resetDailyState: () => {
        const nextData = {
          ...gameData,
          dailyState: {
            date: getTodayKey(),
            ticketIssuedToday: false,
            leveledUpToday: false,
            examLockedForToday: false,
          },
        };
        applyDebugData(nextData);
      },
      addEvolutionTestData: () => {
        const baseData = getDebugPlayableData();
        const baseMonster = getPokemonById(1);
        if (!baseMonster) return;
        const now = new Date().toISOString();
        const previous = baseData.pokemonCards[String(baseMonster.id)];
        const evolutionCandyTypes: PokemonType[] = ["fire", "grass", "water", "light", "dark"];
        const nextData: GameData = {
          ...baseData,
          candiesByType: evolutionCandyTypes.reduce(
            (candies, type) => ({
              ...candies,
              [type]: Math.max(candies[type] ?? 0, 3),
            }),
            { ...baseData.candiesByType },
          ),
          pokemonCards: {
            ...baseData.pokemonCards,
            [String(baseMonster.id)]: {
              pokemonId: baseMonster.id,
              nameJa: baseMonster.nameJa,
              owned: true,
              primaryType: baseMonster.primaryType,
              shinyLevel: previous?.shinyLevel ?? 0,
              obtainedCount: Math.max(1, previous?.obtainedCount ?? 1),
              lastObtainedAt: previous?.lastObtainedAt ?? now,
            },
          },
          recentPokemonIds: [baseMonster.id, ...baseData.recentPokemonIds.filter((id) => id !== baseMonster.id)].slice(0, 6),
        };
        applyDebugData(nextData, "pokedex");
      },
      previewKiraLevelUp: (oldLevel = 1, newLevel = 2) => {
        const pokemon = getPokemonById(1) ?? getPokemonById(4) ?? getPokemonById(7);
        if (!pokemon) return;
        const nextLevel = clampKiraLevel(newLevel);
        const previousLevel = Math.min(clampKiraLevel(oldLevel), nextLevel);
        setShinyResult({
          pokemonName: pokemon.nameJa,
          pokemonId: pokemon.id,
          previousLevel,
          level: nextLevel,
          previewKey: makePreviewKey(),
        });
        setSelectedPokemonId(pokemon.id);
        setKiraCardPreview(null);
        setScreen("shinyResult");
      },
      previewKiraCard: (level = CARD_LEVEL_MAX) => {
        const pokemon = getPokemonById(1) ?? getPokemonById(4) ?? getPokemonById(7);
        if (!pokemon) return;
        setKiraCardPreview({
          pokemonId: pokemon.id,
          level: clampKiraLevel(level),
          previewKey: makePreviewKey(),
        });
        setSelectedPokemonId(pokemon.id);
        setScreen("kiraCardPreview");
      },
      previewPokemonDetail: (pokemonId = 1, shinyLevel = CARD_LEVEL_MAX) => {
        const pokemon = getPokemonById(pokemonId) ?? getPokemonById(1) ?? getPokemonById(4) ?? getPokemonById(7);
        if (!pokemon) return;
        const baseData = getDebugPlayableData();
        const previous = baseData.pokemonCards[String(pokemon.id)];
        const now = new Date().toISOString();
        const nextData: GameData = {
          ...baseData,
          pokemonCards: {
            ...baseData.pokemonCards,
            [String(pokemon.id)]: {
              pokemonId: pokemon.id,
              nameJa: pokemon.nameJa,
              owned: true,
              primaryType: pokemon.primaryType,
              shinyLevel: clampKiraLevel(shinyLevel),
              obtainedCount: Math.max(1, previous?.obtainedCount ?? 1),
              lastObtainedAt: previous?.lastObtainedAt ?? now,
            },
          },
          recentPokemonIds: [pokemon.id, ...baseData.recentPokemonIds.filter((id) => id !== pokemon.id)].slice(0, 6),
        };
        commit(nextData);
        clearPlayState();
        setSelectedPokemonId(pokemon.id);
        setPokemonDetailBackScreen("pokedex");
        setScreen("pokemonDetail");
      },
      previewRewardPokemon: (pokemonId = 1, options = {}) => {
        const pokemon = getPokemonById(pokemonId) ?? getPokemonById(1) ?? getPokemonById(4) ?? getPokemonById(7);
        if (!pokemon) return;
        const candyAmount = Math.max(1, Math.min(20, Math.round(options.candyAmount ?? 1)));
        const baseData = getDebugPlayableData();
        const key = String(pokemon.id);
        const now = new Date().toISOString();
        const pokemonCards = { ...baseData.pokemonCards };
        if (options.duplicate) {
          pokemonCards[key] = {
            pokemonId: pokemon.id,
            nameJa: pokemon.nameJa,
            owned: true,
            primaryType: pokemon.primaryType,
            shinyLevel: pokemonCards[key]?.shinyLevel ?? 0,
            obtainedCount: Math.max(1, pokemonCards[key]?.obtainedCount ?? 1),
            lastObtainedAt: pokemonCards[key]?.lastObtainedAt ?? now,
          };
        } else {
          delete pokemonCards[key];
        }
        const reward = addPokemonReward({ ...baseData, pokemonCards }, pokemon, candyAmount);
        commit(reward.data);
        clearPlayState();
        setRewardState({ pokemon, candyAmount, isFirstCatch: reward.isFirstCatch });
        setSelectedPokemonId(pokemon.id);
        setScreen("reward");
      },
      grantPokemonCandy: (pokemonId = 1, amount = 5) => {
        const pokemon = getPokemonById(pokemonId) ?? getPokemonById(1) ?? getPokemonById(4) ?? getPokemonById(7);
        if (!pokemon) return;
        const safeAmount = Math.max(0, Math.min(99, Math.round(amount)));
        const nextData: GameData = {
          ...gameData,
          candiesByType: {
            ...gameData.candiesByType,
            [pokemon.primaryType]: (gameData.candiesByType[pokemon.primaryType] ?? 0) + safeAmount,
          },
        };
        commit(nextData);
      },
      setTypeCandy: (type = "fire", amount = 5) => {
        const safeAmount = Math.max(0, Math.min(99, Math.round(amount)));
        const nextData: GameData = {
          ...gameData,
          candiesByType: {
            ...gameData.candiesByType,
            [type]: safeAmount,
          },
        };
        commit(nextData);
      },
      addRainbowShards: (amount = 1) => {
        const safeAmount = normalizeDebugCount(amount);
        commit({ ...gameData, rainbowShards: gameData.rainbowShards + safeAmount });
      },
      setRainbowShards: (amount = 0) => {
        commit({ ...gameData, rainbowShards: normalizeDebugCount(amount) });
      },
      addRainbowCandy: (amount = 1) => {
        const safeAmount = normalizeDebugCount(amount);
        commit({ ...gameData, rainbowCandy: gameData.rainbowCandy + safeAmount });
      },
      setRainbowCandy: (amount = 0) => {
        commit({ ...gameData, rainbowCandy: normalizeDebugCount(amount) });
      },
      getPokedexActionFilterSummary: () => getPokedexActionFilterSummary(gameData),
      getSpecialCollectionSummary: () => getSpecialCollectionSummary(gameData),
      listSpecialGachaPool: () => {
        const pools = getSpecialGachaPools();
        const toSample = (pokemon: PokemonData) => ({
          id: pokemon.id,
          nameJa: pokemon.nameJa,
          primaryType: pokemon.primaryType,
        });
        return {
          legendary: {
            count: pools.legendary.length,
            samples: pools.legendary.slice(0, 8).map(toSample),
          },
          mythical: {
            count: pools.mythical.length,
            samples: pools.mythical.slice(0, 8).map(toSample),
          },
        };
      },
      previewSpecialGachaDraw: () => {
        const draw = getRandomSpecialGachaPokemon();
        if (!draw) return null;
        return {
          category: draw.category,
          pokemonId: draw.pokemon.id,
          nameJa: draw.pokemon.nameJa,
        };
      },
      previewSpecialGachaAnimation: () => {
        const draw = getRandomSpecialGachaPokemon();
        if (!draw) return;
        const isFirstCatch = !gameData.pokemonCards[String(draw.pokemon.id)]?.owned;
        setGachaError(null);
        setSpecialGachaResult({
          pokemon: draw.pokemon,
          isFirstCatch,
          rainbowCandyEarned: isFirstCatch ? 0 : 1,
        });
        setSelectedPokemonId(draw.pokemon.id);
        setScreen("gachaReveal");
      },
      previewSe: (type) => {
        if (!isSeType(type)) return false;
        playSe(type, { seEnabled: true, bgmEnabled: false });
        return true;
      },
      setSeEnabled: (enabled) => {
        commit({
          ...gameData,
          soundSettings: {
            ...gameData.soundSettings,
            seEnabled: Boolean(enabled),
          },
        });
      },
      previewHomePokemon: () => {
        clearPlayState();
        setScreen("home");
      },
      listRewardPokemonPool: () =>
        getRewardPokemonPool().map((pokemon) => ({
          id: pokemon.id,
          nameJa: pokemon.nameJa,
          types: formatPokemonTypes(pokemon),
          primaryType: pokemon.primaryType,
        })),
      listRewardPokemonPoolSummary: () =>
        getRewardPokemonPool().map((pokemon) => ({
          pokemonId: pokemon.id,
          nameJa: pokemon.nameJa,
          primaryType: pokemon.primaryType,
          typesText: formatPokemonTypes(pokemon),
          evolvesFromId: pokemon.evolvesFromId,
          evolutionTargetIds: pokemon.evolutions?.map((evolution) => evolution.toPokemonId) ?? [],
          isBaseRewardPokemon: pokemon.isBaseRewardPokemon ?? true,
          isDefaultForm: pokemon.isDefaultForm ?? true,
          hasAlternateForms: pokemon.hasAlternateForms ?? false,
          isLegendary: pokemon.isLegendary ?? false,
          isMythical: pokemon.isMythical ?? false,
        })),
      listEvolutionOptions: (pokemonId = 1) => {
        const pokemon = getPokemonById(pokemonId);
        if (!pokemon) return [];
        return getEvolutionOptions(pokemon).map((option) => ({
          toPokemonId: option.target.id,
          nameJa: option.target.nameJa,
          candyType: option.candyType,
          candyCost: option.candyCost,
          alreadyOwned: isGrowthTargetOwned(gameData, option),
          available: canUseEvolutionOption(gameData, option),
          disabledReason: isGrowthTargetOwned(gameData, option)
            ? "alreadyOwned"
            : canUseEvolutionOption(gameData, option)
              ? "available"
              : "notEnoughCandy",
        }));
      },
    };

    return () => {
      delete window.__sansuuDebug;
    };
  }, [gameData, screen]);

  function enterReward() {
    if (!result) return;
    if (!result.rewardEligible) return;
    const pokemon = getRandomRewardPokemon();
    const candyAmount = getCandyAmount(result.mode, result.correctCount);
    const reward = addPokemonReward(gameData, pokemon, candyAmount);
    commit(reward.data);
    playSe("reward", gameData.soundSettings);
    setRewardState({ pokemon, candyAmount, isFirstCatch: reward.isFirstCatch });
    setScreen("reward");
  }

  function drawSpecialGacha() {
    const cost = 10;
    if (specialGachaBusyRef.current) return;
    if (gameData.rainbowShards < cost) {
      setGachaError(null);
      return;
    }

    specialGachaBusyRef.current = true;
    const draw = getRandomSpecialGachaPokemon();
    if (!draw) {
      specialGachaBusyRef.current = false;
      setGachaError("いまは スペシャルモンスターに あえないよ");
      return;
    }
    playSe("gachaCharge", gameData.soundSettings);

    const spentData: GameData = {
      ...gameData,
      rainbowShards: Math.max(0, gameData.rainbowShards - cost),
    };
    const reward = addSpecialPokemonReward(spentData, draw.pokemon, 1);
    commit(reward.data);
    setGachaError(null);
    setSpecialGachaResult({
      pokemon: draw.pokemon,
      isFirstCatch: reward.isFirstCatch,
      rainbowCandyEarned: reward.rainbowCandyEarned,
    });
    setSelectedPokemonId(draw.pokemon.id);
    setScreen("gachaReveal");
  }

  function confirmEvolution() {
    if (selectedPokemonId === null || selectedEvolutionTargetId === null) return;
    const fromPokemon = getPokemonById(selectedPokemonId);
    if (!fromPokemon) return;
    const option = getEvolutionOptions(fromPokemon).find(({ target }) => target.id === selectedEvolutionTargetId);
    if (!option || !canUseEvolutionOption(gameData, option)) return;
    const toPokemon = option.target;
    const nextData = evolvePokemonCard(gameData, fromPokemon, toPokemon, option.candyCost, option.candyType);
    commit(nextData);
    playSe("evolution", gameData.soundSettings);
    setEvolutionResult({
      fromName: fromPokemon.nameJa,
      fromPokemonId: fromPokemon.id,
      toName: toPokemon.nameJa,
      toPokemonId: toPokemon.id,
    });
    setSelectedPokemonId(toPokemon.id);
    setSelectedEvolutionTargetId(null);
    setScreen("evolutionResult");
  }

  function confirmShinyUpgrade() {
    if (selectedPokemonId === null) return;
    const pokemon = getPokemonById(selectedPokemonId);
    if (!pokemon || !canLevelUpCard(pokemon, gameData)) return;
    const previousLevel = getCardLevel(gameData, pokemon);
    const nextData = upgradePokemonCardLevel(gameData, pokemon, getCardLevelCandyCost(gameData, pokemon));
    const nextLevel = getCardLevel(nextData, pokemon);
    commit(nextData);
    playSe("kira", gameData.soundSettings);
    setShinyResult({ pokemonName: pokemon.nameJa, pokemonId: pokemon.id, previousLevel, level: nextLevel, previewKey: makePreviewKey() });
    setScreen("shinyResult");
  }

  function updateSeEnabled(seEnabled: boolean) {
    commit({
      ...gameData,
      soundSettings: {
        ...gameData.soundSettings,
        seEnabled,
      },
    });
  }

  function applyDataReset(kind: ResetKind) {
    const nextData =
      kind === "daily"
        ? resetDailyExamState(gameData)
        : kind === "learning"
          ? resetLearningProgress(gameData)
          : kind === "collection"
            ? resetCollectionData(gameData)
            : resetAllGameData();
    commit(nextData);
    clearPlayState();
    setActiveCourseId("make-number");
    setScreen(kind === "all" ? "initialSetup" : "parentHome");
  }

  useEffect(() => {
    if (screen !== "play" || !session || session.mode !== "exam") return;

    const timer = window.setInterval(() => {
      setSession((current) => {
        if (!current || current.mode !== "exam") return current;
        const elapsed = (Date.now() - current.questionStartedAt) / 1000;
        return {
          ...current,
          remainingSeconds: Math.max(0, gameData.parentSettings.examSecondsPerQuestion - elapsed),
        };
      });
    }, 100);

    return () => window.clearInterval(timer);
  }, [gameData.parentSettings.examSecondsPerQuestion, screen, session?.mode, session?.questionStartedAt]);

  useEffect(() => {
    if (screen === "play" && session?.mode === "exam" && session.remainingSeconds <= 0) {
      answerProblem(null);
    }
  }, [screen, session?.remainingSeconds]);

  const isMakeNumberCourse = activeCourseId === "make-number";
  const activeCourseLabel = COURSE_LABELS[activeCourseId];
  const examStage = getExamStageForCourse(activeCourseId);

  const currentProblem = session?.problems[session.currentIndex];
  const hasUnreadNotices = gameData.lastSeenNoticeVersion !== CURRENT_NOTICE_VERSION;

  return (
    <main className="app">
      <SoundSettingsContext.Provider value={gameData.soundSettings}>
      <div className="stars" />
      {screen === "initialSetup" && (
        <InitialSetup
          onComplete={(passcode, rewardText, examSecondsPerQuestion) => {
            commit({
              ...gameData,
              hasCompletedInitialSetup: true,
              parentSettings: {
                ...gameData.parentSettings,
                passcode,
                rewardText,
                selectedRewardPreset: rewardText,
                examSecondsPerQuestion,
              },
            });
            setScreen("home");
          }}
        />
      )}

      {screen === "home" && (
        <Page title="さんすうモンスターズ" className="home">
          <div className="homeTopRight">
            <BigButton
              label="おしらせ"
              onClick={openNotices}
              variant="quiet"
              className={`homeNotice ${hasUnreadNotices ? "unread" : ""}`}
            />
            <BigButton
              label="おうちのひとへ"
              onClick={() => setScreen("parentPass")}
              variant="quiet"
              className="homeParent"
            />
          </div>
          <BigButton
            label="♪"
            onClick={() => setIsSoundPopoverOpen(true)}
            variant="quiet"
            className="homeSound"
          />
          <HomePokemonCompanion data={gameData} />
          <div className="homeButtons">
            <BigButton label="はじめる" onClick={() => setScreen("learnSelect")} className="homeStart" sound="confirm" />
            <BigButton label="モンスターずかん" onClick={() => setScreen("pokedex")} className="homeLibrary" />
            <BigButton label="チケット" onClick={() => setScreen("tickets")} className="homeTicket" />
            <BigButton
              label="ガチャ"
              onClick={() => setScreen("gacha")}
              className={`homeGacha ${gameData.rainbowShards >= 10 ? "ready" : ""}`}
            />
          </div>
          {isSoundPopoverOpen && (
            <SoundSettingsPopover
              settings={gameData.soundSettings}
              onSeChange={updateSeEnabled}
              onClose={() => setIsSoundPopoverOpen(false)}
            />
          )}
        </Page>
      )}

      {screen === "notices" && (
        <NoticesScreen onHome={goHome} />
      )}

      {screen === "learnSelect" && (
        <Page title="なにをする？" className="learnSelectPage">
          <ChoiceGrid>
            <ChoiceCard
              title="たしたら〇〇"
              badge={getCourseProgress(gameData, "make-number").mastered ? "マスター！" : undefined}
              onClick={() => {
                openCourseMenu("make-number");
              }}
            >
              {getCourseProgress(gameData, "make-number").mastered ? "このれんしゅうは いつでも できるよ" : "あそべるよ"}
            </ChoiceCard>
            <ChoiceCard
              title="たしざん"
              badge={getCourseProgress(gameData, "addition-beginner").unlocked ? undefined : "🔒"}
              onClick={() => {
                setLockedCourseMessage(null);
                setScreen("additionCourseSelect");
              }}
            >
              <CourseStatusLine
                label="やさしい"
                progress={getCourseProgress(gameData, "addition-beginner")}
                lockedText={getUnlockMessage("addition-beginner")}
              />
              <CourseStatusLine
                label="ふつう"
                progress={getCourseProgress(gameData, "addition-normal")}
                lockedText={getUnlockMessage("addition-normal")}
              />
              <CourseStatusLine
                label="チャレンジ"
                progress={getCourseProgress(gameData, "addition-advanced")}
                lockedText="じゅんびちゅう"
                comingSoon
              />
            </ChoiceCard>
            <ChoiceCard
              title="ひきざん"
              badge={getCourseProgress(gameData, "subtraction-beginner").unlocked ? undefined : "🔒"}
              onClick={() => {
                setLockedCourseMessage(null);
                setScreen("subtractionCourseSelect");
              }}
            >
              <CourseStatusLine label="やさしい" progress={getCourseProgress(gameData, "subtraction-beginner")} lockedText={getUnlockMessage("subtraction-beginner")} />
              <CourseStatusLine label="ふつう" progress={getCourseProgress(gameData, "subtraction-intermediate")} lockedText={getUnlockMessage("subtraction-intermediate")} />
              <CourseStatusLine label="チャレンジ" progress={getCourseProgress(gameData, "subtraction-advanced")} lockedText="じゅんびちゅう" comingSoon />
            </ChoiceCard>
          </ChoiceGrid>
          {lockedCourseMessage && <div className="lockMessage">{lockedCourseMessage}</div>}
          <SmallButton label="はじめにもどる" onClick={goHome} />
        </Page>
      )}

      {screen === "additionCourseSelect" && (
        <Page title="たしざんの どれをする？" className="learnSelectPage">
          <ChoiceGrid>
            <ChoiceCard
              title="やさしい"
              badge={
                getCourseProgress(gameData, "addition-beginner").mastered
                  ? "マスター"
                  : getCourseProgress(gameData, "addition-beginner").unlocked
                    ? undefined
                    : "🔒"
              }
              onClick={() => {
                if (getCourseProgress(gameData, "addition-beginner").unlocked) {
                  openCourseMenu("addition-beginner");
                } else {
                  setLockedCourseMessage("まだ あそべないよ。たしたら〇〇を レベル20まで がんばろう！");
                }
              }}
            >
              {getCourseProgress(gameData, "addition-beginner").mastered ? (
                <>
                  マスター<br />このれんしゅうは いつでも できるよ
                </>
              ) : getCourseProgress(gameData, "addition-beginner").unlocked ? (
                "あそべるよ"
              ) : (
                <LockShortText courseLabel="たしたら〇〇" />
              )}
            </ChoiceCard>
            <ChoiceCard
              title="ふつう"
              badge={
                getCourseProgress(gameData, "addition-normal").mastered
                  ? "マスター"
                  : getCourseProgress(gameData, "addition-normal").unlocked
                    ? undefined
                    : "🔒"
              }
              onClick={() => {
                if (getCourseProgress(gameData, "addition-normal").unlocked) {
                  openCourseMenu("addition-normal");
                } else {
                  setLockedCourseMessage("まだ あそべないよ。たしざん やさしいを マスターすると あそべるよ！");
                }
              }}
            >
              {getCourseProgress(gameData, "addition-normal").mastered ? (
                <>
                  マスター<br />このれんしゅうは いつでも できるよ
                </>
              ) : getCourseProgress(gameData, "addition-normal").unlocked ? (
                "あそべるよ"
              ) : (
                <LockShortText courseLabel="たしざん やさしい" />
              )}
            </ChoiceCard>
            <ChoiceCard
              title="チャレンジ"
              badge="じゅんびちゅう"
              onClick={() => {
                setLockedCourseMessage("たしざん チャレンジは じゅんびちゅうだよ。もうすこし まってね");
              }}
            >
              <span className="comingSoonText">
                じゅんびちゅう<br />もうすこし まってね
              </span>
            </ChoiceCard>
          </ChoiceGrid>
          {lockedCourseMessage && <div className="lockMessage">{lockedCourseMessage}</div>}
          <SmallButton label="もどる" onClick={() => setScreen("learnSelect")} />
        </Page>
      )}

      {screen === "subtractionCourseSelect" && (
        <Page title="ひきざんの どれをする？" className="learnSelectPage">
          <ChoiceGrid>
            <ChoiceCard
              title="やさしい"
              badge={
                getCourseProgress(gameData, "subtraction-beginner").mastered
                  ? "マスター"
                  : getCourseProgress(gameData, "subtraction-beginner").unlocked
                    ? undefined
                    : "🔒"
              }
              onClick={() => {
                if (getCourseProgress(gameData, "subtraction-beginner").unlocked) {
                  openCourseMenu("subtraction-beginner");
                } else {
                  setLockedCourseMessage("まだ あそべないよ。たしざん やさしいを マスターすると あそべるよ！");
                }
              }}
            >
              {getCourseProgress(gameData, "subtraction-beginner").mastered ? (
                <>
                  マスター<br />このれんしゅうは いつでも できるよ
                </>
              ) : getCourseProgress(gameData, "subtraction-beginner").unlocked ? (
                "あそべるよ"
              ) : (
                <LockShortText courseLabel="たしざん やさしい" />
              )}
            </ChoiceCard>
            <ChoiceCard
              title="ふつう"
              badge={
                getCourseProgress(gameData, "subtraction-intermediate").mastered
                  ? "マスター"
                  : getCourseProgress(gameData, "subtraction-intermediate").unlocked
                    ? undefined
                    : "🔒"
              }
              onClick={() => {
                if (getCourseProgress(gameData, "subtraction-intermediate").unlocked) {
                  openCourseMenu("subtraction-intermediate");
                } else {
                  setLockedCourseMessage("まだ あそべないよ。ひきざん やさしいを マスターすると あそべるよ！");
                }
              }}
            >
              {getCourseProgress(gameData, "subtraction-intermediate").mastered ? (
                <>
                  マスター<br />このれんしゅうは いつでも できるよ
                </>
              ) : getCourseProgress(gameData, "subtraction-intermediate").unlocked ? (
                "あそべるよ"
              ) : (
                <LockShortText courseLabel="ひきざん やさしい" />
              )}
            </ChoiceCard>
            <ChoiceCard
              title="チャレンジ"
              badge="じゅんびちゅう"
              onClick={() => {
                setLockedCourseMessage("ひきざん チャレンジは じゅんびちゅうだよ。もうすこし まってね");
              }}
            >
              <span className="comingSoonText">
                じゅんびちゅう<br />もうすこし まってね
              </span>
            </ChoiceCard>
          </ChoiceGrid>
          {lockedCourseMessage && <div className="lockMessage">{lockedCourseMessage}</div>}
          <SmallButton label="もどる" onClick={() => setScreen("learnSelect")} />
        </Page>
      )}

      {screen === "comingSoon" && (
        <Page title="じゅんびちゅうだよ">
          <p className="lead">またあとで あそべるよ</p>
          <BigButton label="はじめにもどる" onClick={goHome} />
        </Page>
      )}

      {screen === "makeTargetMenu" && (
        <Page title={activeCourseLabel}>
          {progress.mastered && (
            <div className="notice masterNotice">
              <strong>{activeCourseLabel} マスター！</strong>
              <span>このれんしゅうは いつでも できるよ</span>
              <span>チケットは つぎのステージで ゲットしよう！</span>
            </div>
          )}
          <h2>どっちにする？</h2>
          <ChoiceGrid>
            <ChoiceCard
              title="れんしゅう"
              onClick={startPracticeForActiveCourse}
              sound="confirm"
            >
              ドットをみながら<br />ゆっくり やってみよう
            </ChoiceCard>
            <ChoiceCard
              title="ほんばん"
              badge={examLocked ? "きょうは おしまい" : undefined}
              onClick={() => {
                setScreen(examLocked ? "examLocked" : "examIntro");
              }}
            >
              {examLocked ? (
                "ほんばんは また あした！"
              ) : (
                <>
                  5もん ぜんぶせいかいで クリア<br />
                  レベルアップまで あと{remainingClears}かい
                </>
              )}
            </ChoiceCard>
          </ChoiceGrid>
          {lockedCourseMessage && <div className="lockMessage">{lockedCourseMessage}</div>}
          <SmallButton label="はじめにもどる" onClick={goHome} />
        </Page>
      )}

      {screen === "examLocked" && (
        <Page title="きょうの チケットは">
          <p className="lead">もう ゲットしたよ！</p>
          <p>ほんばんは また あした！</p>
          <p>れんしゅうや モンスターずかんで<br />あそんでね</p>
          <div className="buttonRow">
            <BigButton label="れんしゅうする" onClick={startPracticeForActiveCourse} />
            <BigButton label="モンスターずかんをみる" onClick={() => setScreen("pokedex")} />
            <BigButton label="チケットをみる" onClick={() => setScreen("tickets")} />
            <BigButton label="はじめにもどる" onClick={goHome} />
          </div>
        </Page>
      )}

      {screen === "practiceStage" && (
        <Page title="れんしゅうを えらぼう">
          <ChoiceGrid>
            <ChoiceCard title="たしたら5〜7" onClick={() => startSession("practice", "target5to7")} sound="confirm">
              ドットをみながら<br />ゆっくり やってみよう
            </ChoiceCard>
            <ChoiceCard title="たしたら8〜10" onClick={() => startSession("practice", "target8to10")} sound="confirm">
              10にちかいかずに<br />チャレンジ
            </ChoiceCard>
          </ChoiceGrid>
          <SmallButton label="もどる" onClick={() => setScreen("makeTargetMenu")} />
        </Page>
      )}

      {screen === "examIntro" && (
        <Page title="ほんばん">
          <p className="lead">5もん ぜんぶせいかいで クリア！</p>
          <p>じかんないに がんばろう</p>
          <div className="levelBox">
            <span>レベルアップゲージ</span>
            <LevelGauge data={gameData} courseId={activeCourseId} />
            <strong>あと{remainingClears}かい！</strong>
          </div>
          <div className="buttonRow">
            <BigButton label="スタート" onClick={() => startSession("exam", examStage, activeCourseId)} sound="confirm" />
            <BigButton label="もどる" onClick={() => setScreen("makeTargetMenu")} variant="quiet" />
          </div>
        </Page>
      )}

      {screen === "play" && session && currentProblem && (
        session.mode === "practice" && session.stage === "additionNormal" ? (
          <AdditionNormalPracticeScreen session={session} problem={currentProblem} onAnswer={answerProblem} onStopRequest={requestPracticeStop} />
        ) : session.mode === "practice" && session.stage === "subtractionNormal" ? (
          <SubtractionNormalPracticeScreen session={session} problem={currentProblem} onAnswer={answerProblem} onStopRequest={requestPracticeStop} />
        ) : (
          <PlayScreen
            session={session}
            problem={currentProblem}
            timeLimit={gameData.parentSettings.examSecondsPerQuestion}
            onAnswer={answerProblem}
            onStopRequest={session.mode === "practice" ? requestPracticeStop : quitExamEarly}
          />
        )
      )}

      {screen === "practiceStopConfirm" && session && (
        <PracticeStopConfirmScreen onContinue={continuePractice} onStop={stopPracticeHere} />
      )}

      {screen === "practiceStopped" && practiceStopSummary && (
        <PracticeStoppedScreen summary={practiceStopSummary} onNext={returnFromPracticeStop} />
      )}

      {screen === "answer" && answerState && session && (
        <AnswerScreen
          mode={session.mode}
          courseId={session.courseId}
          answerState={answerState}
          completedCount={session.answers.length}
          total={session.problems.length}
          onNext={goNextAfterAnswer}
        />
      )}

      {screen === "result" && result && (
        <ResultScreen
          result={result}
          onReward={enterReward}
          onRetry={() => startSession(result.mode, result.stage, result.courseId)}
          onHome={goHome}
        />
      )}

      {screen === "reward" && rewardState && (
        <RewardScreen
          data={gameData}
          reward={rewardState}
          result={result}
          onNext={() => setScreen("afterReward")}
          onRetry={() => {
            if (!result) return;
            startSession(result.mode, result.stage, result.courseId);
          }}
          onShiny={() => {
            setSelectedPokemonId(rewardState.pokemon.id);
            setPokemonDetailBackScreen("afterReward");
            setScreen("shinyConfirm");
          }}
          onEvolve={() => {
            setSelectedPokemonId(rewardState.pokemon.id);
            setPokemonDetailBackScreen("afterReward");
            const options = getEvolutionOptions(rewardState.pokemon);
            if (options.length === 1) {
              setSelectedEvolutionTargetId(options[0].target.id);
              setScreen("evolutionConfirm");
              return;
            }
            setScreen("evolutionSelect");
          }}
        />
      )}

      {screen === "afterReward" && (
        <Page title="つぎは どうする？" className={result?.mode === "exam" && !examLocked ? "afterRewardPage retryReady" : "afterRewardPage"}>
          <div className={result?.mode === "exam" && !examLocked ? "retryActions" : "buttonRow"}>
            {result?.mode === "exam" && !examLocked ? (
              <BigButton
                label="もういちどチャレンジ！"
                onClick={() => result && startSession("exam", getExamStageForCourse(result.courseId), result.courseId)}
                className="retryButton"
              />
            ) : (
              <BigButton
                label="れんしゅうする"
                onClick={() => {
                  if (!result) return;
                  setActiveCourseId(result.courseId);
                  if (result.courseId === "make-number") {
                    setScreen("practiceStage");
                    return;
                  }
                  startSession("practice", getExamStageForCourse(result.courseId), result.courseId);
                }}
              />
            )}
            <BigButton label="モンスターずかんをみる" onClick={() => setScreen("pokedex")} className="afterSecondary" />
            <BigButton label="チケットをみる" onClick={() => setScreen("tickets")} className="afterSecondary" />
            <BigButton label="はじめにもどる" onClick={goHome} variant="quiet" className="afterHome" />
          </div>
        </Page>
      )}

      {screen === "pokedex" && (
        <PokedexScreen
          data={gameData}
          onSelectPokemon={(pokemonId) => {
            setSelectedPokemonId(pokemonId);
            setPokemonDetailBackScreen("pokedex");
            setScreen("pokemonDetail");
          }}
          onSelectRegion={(regionId) => {
            setSelectedRegionId(regionId);
            setScreen("pokedexRegion");
          }}
          onSelectActionFilter={(filter) => {
            setSelectedPokedexActionFilter(filter);
            setScreen("pokedexActionFilter");
          }}
          onHome={goHome}
        />
      )}

      {screen === "pokedexActionFilter" && (
        <PokedexActionFilterScreen
          data={gameData}
          filter={selectedPokedexActionFilter}
          onSelect={(pokemonId) => {
            setSelectedPokemonId(pokemonId);
            setPokemonDetailBackScreen("pokedexActionFilter");
            setScreen("pokemonDetail");
          }}
          onBack={() => setScreen("pokedex")}
        />
      )}

      {screen === "pokedexRegion" && (
        <PokedexRegionScreen
          data={gameData}
          regionId={selectedRegionId}
          onSelect={(pokemonId) => {
            setSelectedPokemonId(pokemonId);
            setPokemonDetailBackScreen("pokedexRegion");
            setScreen("pokemonDetail");
          }}
          onBack={() => setScreen("pokedex")}
        />
      )}

      {screen === "pokemonDetail" && selectedPokemonId !== null && (
        <PokemonDetailScreen
          data={gameData}
          pokemonId={selectedPokemonId}
          onBack={() => setScreen(pokemonDetailBackScreen)}
          onEvolve={() => {
            const pokemon = getPokemonById(selectedPokemonId);
            if (!pokemon) return;
            const options = getEvolutionOptions(pokemon);
            if (options.length === 1) {
              setSelectedEvolutionTargetId(options[0].target.id);
              setScreen("evolutionConfirm");
              return;
            }
            setScreen("evolutionSelect");
          }}
          onShiny={() => setScreen("shinyConfirm")}
        />
      )}

      {screen === "evolutionSelect" && selectedPokemonId !== null && (
        <EvolutionSelectScreen
          data={gameData}
          pokemonId={selectedPokemonId}
          onBack={() => setScreen("pokemonDetail")}
          onSelect={(targetPokemonId) => {
            setSelectedEvolutionTargetId(targetPokemonId);
            setScreen("evolutionConfirm");
          }}
        />
      )}

      {screen === "evolutionConfirm" && selectedPokemonId !== null && selectedEvolutionTargetId !== null && (
        <EvolutionConfirmScreen
          data={gameData}
          pokemonId={selectedPokemonId}
          targetPokemonId={selectedEvolutionTargetId}
          onCancel={() => setScreen("pokemonDetail")}
          onConfirm={confirmEvolution}
        />
      )}

      {screen === "evolutionResult" && evolutionResult && (
        <EvolutionResultScreen result={evolutionResult} onNext={() => setScreen("pokemonDetail")} />
      )}

      {screen === "shinyConfirm" && selectedPokemonId !== null && (
        <ShinyConfirmScreen
          data={gameData}
          pokemonId={selectedPokemonId}
          onCancel={() => setScreen("pokemonDetail")}
          onConfirm={confirmShinyUpgrade}
        />
      )}

      {screen === "shinyResult" && shinyResult && (
        <ShinyResultScreen key={shinyResult.previewKey ?? `${shinyResult.pokemonId}-${shinyResult.level}`} result={shinyResult} onNext={() => setScreen("pokemonDetail")} />
      )}

      {screen === "kiraCardPreview" && kiraCardPreview && (
        <KiraCardPreviewScreen
          key={kiraCardPreview.previewKey}
          preview={kiraCardPreview}
          onNext={() => setScreen("pokemonDetail")}
        />
      )}

      {screen === "tickets" && (
        <TicketsScreen
          data={gameData}
          onUse={(rewardText) => {
            setSelectedTicket(rewardText);
            setScreen("ticketConfirm");
          }}
          onPractice={() => setScreen("practiceStage")}
          onExam={() => setScreen("examIntro")}
          onHome={goHome}
        />
      )}

      {screen === "gacha" && (
        <GachaScreen
          rainbowShards={gameData.rainbowShards}
          specialSummary={getSpecialCollectionSummary(gameData)}
          errorMessage={gachaError}
          onDraw={drawSpecialGacha}
          onBack={goHome}
        />
      )}

      {screen === "gachaReveal" && specialGachaResult && (
        <SpecialGachaRevealScreen
          onDone={() => {
            specialGachaBusyRef.current = false;
            setScreen("gachaResult");
          }}
        />
      )}

      {screen === "gachaResult" && specialGachaResult && (
        <SpecialGachaResultScreen
          result={specialGachaResult}
          rainbowShards={gameData.rainbowShards}
          rainbowCandy={gameData.rainbowCandy}
          onAgain={drawSpecialGacha}
          onBack={() => {
            setSpecialGachaResult(null);
            specialGachaBusyRef.current = false;
            setScreen("gacha");
          }}
          onHome={goHome}
        />
      )}

      {screen === "ticketConfirm" && selectedTicket && (
        <TicketConfirmScreen
          rewardText={selectedTicket}
          onCancel={() => setScreen("tickets")}
          onUse={() => {
            commit({
              ...gameData,
              tickets: gameData.tickets
                .map((ticket) =>
                  ticket.rewardText === selectedTicket ? { ...ticket, count: ticket.count - 1 } : ticket,
                )
                .filter((ticket) => ticket.count > 0),
            });
            setSelectedTicket(null);
            setScreen("tickets");
          }}
        />
      )}

      {screen === "parentPass" && (
        <ParentPassScreen
          value={passcodeInput}
          onChange={setPasscodeInput}
          onBack={goHome}
          onSubmit={() => {
            if (passcodeInput === gameData.parentSettings.passcode) {
              setPasscodeInput("");
              setScreen("parentHome");
            }
          }}
        />
      )}

      {screen === "parentHome" && (
        <ParentHomeScreen
          data={gameData}
          onReward={() => setScreen("rewardSettings")}
          onExam={() => setScreen("examSettings")}
          onPassword={() => setScreen("passwordSettings")}
          onDataReset={() => setScreen("dataReset")}
          onHome={goHome}
        />
      )}

      {screen === "rewardSettings" && (
        <RewardSettingsScreen
          data={gameData}
          onSave={(rewardText, selectedRewardPreset) => {
            commit({
              ...gameData,
              parentSettings: { ...gameData.parentSettings, rewardText, selectedRewardPreset },
            });
            setScreen("parentHome");
          }}
          onBack={() => setScreen("parentHome")}
        />
      )}

      {screen === "examSettings" && (
        <ExamSettingsScreen
          data={gameData}
          onSave={(examSecondsPerQuestion) => {
            commit({
              ...gameData,
              parentSettings: { ...gameData.parentSettings, examSecondsPerQuestion },
            });
            setScreen("parentHome");
          }}
          onBack={() => setScreen("parentHome")}
        />
      )}

      {screen === "passwordSettings" && (
        <PasswordSettingsScreen
          onSave={(passcode) => {
            commit({ ...gameData, parentSettings: { ...gameData.parentSettings, passcode } });
            setScreen("parentHome");
          }}
          onBack={() => setScreen("parentHome")}
        />
      )}

      {screen === "dataReset" && (
        <DataResetScreen
          onSelect={(kind) => {
            setSelectedResetKind(kind);
            setScreen("dataResetConfirm");
          }}
          onBack={() => setScreen("parentHome")}
        />
      )}

      {screen === "dataResetConfirm" && selectedResetKind && (
        <DataResetConfirmScreen
          resetKind={selectedResetKind}
          onCancel={() => setScreen("dataReset")}
          onConfirm={() => applyDataReset(selectedResetKind)}
        />
      )}
      </SoundSettingsContext.Provider>
    </main>
  );
}

function Page({
  title,
  children,
  className = "",
  ariaLive,
  onClick,
}: {
  title: string;
  children: React.ReactNode;
  className?: string;
  ariaLive?: "off" | "polite" | "assertive";
  onClick?: () => void;
}) {
  return (
    <section className={`page ${className}`} aria-live={ariaLive} onClick={onClick}>
      <h1>{title}</h1>
      {children}
    </section>
  );
}

function SoundSettingsPopover({
  settings,
  onSeChange,
  onClose,
}: {
  settings: SoundSettings;
  onSeChange: (enabled: boolean) => void;
  onClose: () => void;
}) {
  const soundSettings = useContext(SoundSettingsContext);
  const handleSeChange = (enabled: boolean) => {
    playSe("tap", soundSettings);
    onSeChange(enabled);
  };

  return (
    <div className="soundPopoverBackdrop" role="presentation">
      <section className="soundPopover" role="dialog" aria-modal="true" aria-labelledby="soundPopoverTitle">
        <h2 id="soundPopoverTitle">おと</h2>
        <div className="soundSettingRow">
          <span>こうかおん</span>
          <div className="soundToggleGroup" role="group" aria-label="こうかおん">
            <button
              type="button"
              className={settings.seEnabled ? "active" : ""}
              aria-pressed={settings.seEnabled}
              onClick={() => handleSeChange(true)}
            >
              オン
            </button>
            <button
              type="button"
              className={!settings.seEnabled ? "active" : ""}
              aria-pressed={!settings.seEnabled}
              onClick={() => handleSeChange(false)}
            >
              オフ
            </button>
          </div>
        </div>
        <div className="soundSettingRow musicPending">
          <span>おんがく</span>
          <strong>じゅんびちゅう</strong>
        </div>
        <SmallButton label="とじる" onClick={onClose} />
      </section>
    </div>
  );
}

function BigButton({
  label,
  onClick,
  variant = "primary",
  className = "",
  disabled = false,
  sound = "tap",
}: {
  label: string;
  onClick: () => void;
  variant?: "primary" | "quiet";
  className?: string;
  disabled?: boolean;
  sound?: "tap" | "confirm";
}) {
  const soundSettings = useContext(SoundSettingsContext);
  const handleClick = () => {
    playSe(sound, soundSettings);
    onClick();
  };

  return (
    <button className={`bigButton ${variant} ${className}`} onClick={handleClick} disabled={disabled}>
      {label}
    </button>
  );
}

function SmallButton({ label, onClick }: { label: string; onClick: () => void }) {
  const soundSettings = useContext(SoundSettingsContext);
  const handleClick = () => {
    playSe("tap", soundSettings);
    onClick();
  };

  return (
    <button className="smallButton" onClick={handleClick}>
      {label}
    </button>
  );
}

function ChoiceGrid({ children }: { children: React.ReactNode }) {
  return <div className="choiceGrid">{children}</div>;
}

function ChoiceCard({
  title,
  badge,
  children,
  onClick,
  sound = "tap",
}: {
  title: string;
  badge?: string;
  children: React.ReactNode;
  onClick: () => void;
  sound?: "tap" | "confirm";
}) {
  const soundSettings = useContext(SoundSettingsContext);
  const handleClick = () => {
    playSe(sound, soundSettings);
    onClick();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      handleClick();
    }
  };

  return (
    <div className="choiceCard" role="button" tabIndex={0} onClick={handleClick} onKeyDown={handleKeyDown}>
      {badge && <span className="badge">{badge}</span>}
      <strong>{title}</strong>
      <div className="choiceContent">{children}</div>
    </div>
  );
}

function CourseStatusLine({
  label,
  progress,
  lockedText,
  onSelect,
  comingSoon = false,
}: {
  label: string;
  progress: CourseProgress;
  lockedText: string;
  onSelect?: () => void;
  comingSoon?: boolean;
}) {
  let status = `🔒 ${lockedText}`;
  if (comingSoon) {
    status = "じゅんびちゅう";
  } else if (progress.mastered) {
    status = "マスター";
  } else if (progress.unlocked) {
    status = "あそべるよ";
  }

  return (
    <button
      type="button"
      className={`courseStatusLine ${progress.unlocked && !comingSoon ? "unlocked" : "locked"} ${progress.mastered ? "mastered" : ""} ${comingSoon ? "comingSoon" : ""}`}
      onClick={(event) => {
        if (onSelect) event.stopPropagation();
        onSelect?.();
      }}
    >
      <b>{label}</b>
      <span>{status}</span>
    </button>
  );
}

function LockShortText({ courseLabel }: { courseLabel: string }) {
  return (
    <span className="lockShortText">
      <span aria-hidden="true">🔒</span>
      <span>{courseLabel}</span>
      <span>Lv.20で あそべるよ</span>
    </span>
  );
}

function InitialSetup({
  onComplete,
}: {
  onComplete: (passcode: string, rewardText: string, examSecondsPerQuestion: number) => void;
}) {
  const [step, setStep] = useState(0);
  const [passcode, setPasscode] = useState("");
  const [rewardText, setRewardText] = useState("アイス1こ");
  const [seconds, setSeconds] = useState(15);
  const canSavePasscode = /^\d{4}$/.test(passcode);
  const canSaveReward = rewardText.trim().length > 0;
  const safeSeconds = normalizeExamSecondsPerQuestion(seconds);
  const stepNames = ["開始", "パスワード", "ごほうび", "時間", "完了", "トップ"];

  return (
    <Page title={step === 0 ? "初回設定" : "保護者向け初回設定"} className="setupPage">
      <div className="setupFlow">
        <div className="setupSteps" aria-label="初回設定の進み具合">
          {stepNames.map((name, index) => (
            <span key={name} className={index <= step ? "active" : ""}>
              {index + 1}
            </span>
          ))}
        </div>

        {step === 0 && (
          <div className="setupCard">
            <p className="lead">保護者の方が設定してください</p>
            <p>
              保護者用パスワード、ごほうび内容、
              <br />
              本番モードの1問あたりの制限時間を設定します。
            </p>
            <BigButton label="つぎへ" onClick={() => setStep(1)} />
          </div>
        )}

        {step === 1 && (
          <div className="setupCard">
            <h2>パスワード設定</h2>
            <p>
              保護者設定に入るための
              <br />
              4桁パスワードを決めてください。
            </p>
            <label>
              保護者用4桁パスワード
              <input
                value={passcode}
                maxLength={4}
                inputMode="numeric"
                onChange={(event) => setPasscode(event.target.value.replace(/\D/g, ""))}
              />
            </label>
            <div className="buttonRow">
              <BigButton label="もどる" onClick={() => setStep(0)} variant="quiet" />
              <button className="bigButton" disabled={!canSavePasscode} onClick={() => setStep(2)}>
                つぎへ
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="setupCard">
            <h2>ごほうび設定</h2>
            <p>
              レベルアップ時に発行される
              <br />
              ごほうびチケットの内容を決めます。
            </p>
            <label>
              ごほうび内容
              <input value={rewardText} onChange={(event) => setRewardText(event.target.value)} />
            </label>
            <div className="presetRow">
              {rewardPresets.map((preset) => (
                <button key={preset} onClick={() => setRewardText(preset)}>
                  {preset}
                </button>
              ))}
            </div>
            <div className="buttonRow">
              <BigButton label="もどる" onClick={() => setStep(1)} variant="quiet" />
              <button className="bigButton" disabled={!canSaveReward} onClick={() => setStep(3)}>
                つぎへ
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="setupCard">
            <h2>本番モード時間設定</h2>
            <p>
              1問あたりの
              <br />
              制限時間を設定します。
            </p>
            <label>
              制限時間
              <span className="inlineInput">
                <span>1問あたり</span>
                <input
                  value={seconds}
                  type="number"
                  min={3}
                  max={60}
                  onChange={(event) => setSeconds(Number(event.target.value))}
                />
                秒
              </span>
            </label>
            <div className="buttonRow">
              <BigButton label="もどる" onClick={() => setStep(2)} variant="quiet" />
              <BigButton label="つぎへ" onClick={() => setStep(4)} />
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="setupCard">
            <h2>設定完了</h2>
            <p className="lead">初回設定が完了しました</p>
            <p>
              ごほうび：{rewardText.trim()}
              <br />
              本番モード：1問あたり {safeSeconds} 秒
            </p>
            <div className="buttonRow">
              <BigButton label="もどる" onClick={() => setStep(3)} variant="quiet" />
              <BigButton label="トップページへ" onClick={() => onComplete(passcode, rewardText.trim(), safeSeconds)} />
            </div>
          </div>
        )}
      </div>
    </Page>
  );
}

function ProblemProgress({ completed, total }: { completed: number; total: number }) {
  const remaining = Math.max(0, total - completed);
  return (
    <div className="problemProgress" aria-label={`${completed}もん おわり`}>
      <span className="progressTitle">モンスターに であうまで</span>
      <div className="progressBars">
        {Array.from({ length: total }, (_, index) => (
          <span key={index} className={index < completed ? "done" : ""} />
        ))}
      </div>
      <span className="progressRemain">あと{remaining}もん</span>
    </div>
  );
}

function NumberPad({ onAnswer, allowExtendedAnswers = false }: { onAnswer: (answer: number) => void; allowExtendedAnswers?: boolean }) {
  const [isExtendedOpen, setIsExtendedOpen] = useState(false);
  const answer = (value: number) => {
    setIsExtendedOpen(false);
    onAnswer(value);
  };

  return (
    <div className="numberPadWrap">
      {isExtendedOpen && (
        <div className="extendedNumberPopup" aria-label="11から20">
          {extendedNumberButtons.map((number) => (
            <button key={number} onClick={() => answer(number)}>
              {number}
            </button>
          ))}
        </div>
      )}
      <div className="numberPad">
        {numberButtons.map((number) => (
          <button key={number} onClick={() => answer(number)}>
            {number}
          </button>
        ))}
        {allowExtendedAnswers && (
          <button className="extendedNumberToggle" onClick={() => setIsExtendedOpen((current) => !current)}>
            11〜20
          </button>
        )}
      </div>
    </div>
  );
}

function DotModel({ problem, reveal = false }: { problem: MathProblem; reveal?: boolean }) {
  if (problem.kind === "addition") {
    const addendA = problem.addendA ?? problem.shown;
    const addendB = problem.addendB ?? Math.max(0, problem.answer - addendA);
    return (
      <div className="dotModel additionDots">
        <div className="dotGroup">
          {Array.from({ length: addendA }, (_, index) => (
            <span key={`a-${index}`} className="filled">
              ●
            </span>
          ))}
        </div>
        <strong>＋</strong>
        <div className="dotGroup second">
          {Array.from({ length: addendB }, (_, index) => (
            <span key={`b-${index}`} className={reveal ? "answerFill" : "filled"}>
              {reveal ? "★" : "●"}
            </span>
          ))}
        </div>
      </div>
    );
  }

  if (problem.kind === "subtraction") {
    const minuend = problem.minuend ?? problem.target;
    const subtrahend = problem.subtrahend ?? problem.shown;
    return (
      <div className="dotModel subtractionDots" aria-label={`${minuend}こから${subtrahend}こ とる`}>
        {Array.from({ length: minuend }, (_, index) => {
          const taken = index >= minuend - subtrahend;
          return (
            <span key={index} className={taken ? "taken" : "filled"}>
              {taken ? "×" : "●"}
            </span>
          );
        })}
      </div>
    );
  }

  return (
    <div className="dotModel">
      {Array.from({ length: problem.target }, (_, index) => {
        const filled = index < problem.shown;
        const revealed = reveal && index >= problem.shown;
        return (
          <span key={index} className={filled ? "filled" : revealed ? "answerFill" : ""}>
            {filled ? "●" : revealed ? "★" : "○"}
          </span>
        );
      })}
    </div>
  );
}

function getProblemTitle(problem: MathProblem): string {
  if (problem.kind === "subtraction") return "ひきざん";
  return problem.kind === "addition" ? "たしざん" : `たしたら${problem.target}`;
}

function getProblemFormula(problem: MathProblem): string {
  if (problem.kind === "addition") {
    return `${problem.addendA ?? problem.shown} + ${problem.addendB ?? 0} = ？`;
  }
  if (problem.kind === "subtraction") {
    return `${problem.minuend ?? problem.target} - ${problem.subtrahend ?? problem.shown} = ？`;
  }
  return `${problem.shown} + ？ = ${problem.target}`;
}

function getCorrectPhrase(problem: MathProblem): string {
  if (problem.kind === "addition") {
    return `${problem.addendA ?? problem.shown}と${problem.addendB ?? 0}で${problem.answer}！`;
  }
  if (problem.kind === "subtraction") {
    return `${problem.minuend ?? problem.target}から${problem.subtrahend ?? problem.shown}をひいて${problem.answer}！`;
  }
  return `${problem.shown}と${problem.answer}で${problem.target}！`;
}

function PlayScreen({
  session,
  problem,
  timeLimit,
  onAnswer,
  onStopRequest,
}: {
  session: Session;
  problem: MathProblem;
  timeLimit: number;
  onAnswer: (answer: number) => void;
  onStopRequest?: () => void;
}) {
  return (
    <section className={`playPage ${session.mode}`}>
      <div className="playTop">
        <div className="playTitle">
          <h1>{session.mode === "practice" ? "れんしゅう" : "ほんばん"}</h1>
          <span>{COURSE_LABELS[session.courseId]}</span>
        </div>
        <ProblemProgress completed={session.answers.length} total={session.problems.length} />
        {onStopRequest && (
          <button className="practiceStopButton" onClick={onStopRequest}>
            {session.mode === "practice" ? "きゅうけい" : "途中でやめる"}
          </button>
        )}
      </div>
      {session.mode === "exam" && (
        <div className="timeTrack">
          <span style={{ width: `${Math.max(0, (session.remainingSeconds / timeLimit) * 100)}%` }} />
        </div>
      )}
      <div className="problemBox">
        <h2>{getProblemTitle(problem)}</h2>
        <div className="formula">{getProblemFormula(problem)}</div>
        {session.mode === "practice" && (problem.kind !== "subtraction" || session.stage === "subtractionBeginner") && (
          <DotModel problem={problem} />
        )}
      </div>
      <NumberPad onAnswer={onAnswer} allowExtendedAnswers={session.stage === "additionNormal"} />
    </section>
  );
}

function PracticeStopConfirmScreen({
  onContinue,
  onStop,
}: {
  onContinue: () => void;
  onStop: () => void;
}) {
  return (
    <Page title="きゅうけいする？" className="practiceStopPage">
      <p className="lead">
        できた もんだいは のこるよ
      </p>
      <div className="buttonRow">
        <BigButton label="つづける" onClick={onContinue} variant="quiet" />
        <BigButton label="きゅうけい" onClick={onStop} />
      </div>
    </Page>
  );
}

function PracticeStoppedScreen({
  summary,
  onNext,
}: {
  summary: PracticeStopSummary;
  onNext: () => void;
}) {
  const message = summary.completedCount > 0 ? `${summary.completedCount}もん できたね！` : "よく がんばったね！";

  return (
    <Page title="よく がんばったね！" className="practiceStopPage">
      <p className="lead">{message}</p>
      <ProblemProgress completed={summary.completedCount} total={summary.total} />
      <BigButton label="もどる" onClick={onNext} />
    </Page>
  );
}

type AdditionStepPhase =
  | "touchBase"
  | "makeTen"
  | "splitIntro"
  | "splitOther"
  | "showSplit"
  | "tenMade"
  | "tenAnswer"
  | "finalAnswer";

type StepFeedback = {
  isCorrect: boolean;
  correctAnswer: number;
  nextPhase: AdditionStepPhase;
};

function AdditionNormalPracticeScreen({
  session,
  problem,
  onAnswer,
  onStopRequest,
}: {
  session: Session;
  problem: MathProblem;
  onAnswer: (answer: number) => void;
  onStopRequest?: () => void;
}) {
  const soundSettings = useContext(SoundSettingsContext);
  const addendA = problem.addendA ?? problem.shown;
  const addendB = problem.addendB ?? Math.max(0, problem.answer - addendA);
  const makeTen = 10 - addendA;
  const rest = addendB - makeTen;
  const [phase, setPhase] = useState<AdditionStepPhase>("touchBase");
  const [feedback, setFeedback] = useState<StepFeedback | null>(null);

  useEffect(() => {
    setPhase("touchBase");
    setFeedback(null);
  }, [problem.id]);

  const answerStep = (selected: number, correctAnswer: number, nextPhase: AdditionStepPhase) => {
    const isCorrect = selected === correctAnswer;
    if (isCorrect) {
      playSe("stepCorrect", soundSettings);
    }
    setFeedback({ isCorrect, correctAnswer, nextPhase: isCorrect ? nextPhase : phase });
  };

  const goNextStep = () => {
    if (!feedback) return;
    setPhase(feedback.nextPhase);
    setFeedback(null);
  };

  const instruction =
    phase === "touchBase"
      ? `まずは ${addendA}を 10にしよう`
      : phase === "makeTen"
        ? `${addendA}を 10にするには？`
        : phase === "splitIntro"
          ? `${makeTen}が わかったね！`
      : phase === "splitOther"
          ? `${addendB}を ${makeTen}と？に わけよう`
          : phase === "showSplit"
            ? `${addendB}が ${makeTen}と${rest}に わかれたよ`
            : phase === "tenMade"
              ? `${addendA} + ${makeTen} が 10に なったよ！`
              : phase === "tenAnswer"
                ? "10を つかって といてみよう"
              : "もとの もんだいを といてみよう";
  const showStepAnswer = Boolean(feedback);

  return (
    <section className="playPage practice additionStepPage">
      <div className="playTop">
        <div className="playTitle">
          <h1>れんしゅう</h1>
          <span>{COURSE_LABELS[session.courseId]}</span>
        </div>
        <ProblemProgress completed={session.answers.length} total={session.problems.length} />
        {onStopRequest && <button className="practiceStopButton" onClick={onStopRequest}>きゅうけい</button>}
      </div>
      <div className="problemBox additionStepBox">
        <h2>10を つくろう</h2>
        {phase === "touchBase" ? (
          <div className="formula smallFormula">{addendA} + {addendB} = ？</div>
        ) : (
          <div className="originalProblemHint">もとのもんだい：{addendA} + {addendB}</div>
        )}
        <p className="stepInstruction">{instruction}</p>

        {phase === "touchBase" && (
          <button className="baseTouchButton" onClick={() => setPhase("makeTen")}>
            {addendA}
          </button>
        )}

        {phase === "makeTen" && (
          <div className="stepFormula focusFormula">
            <span>{addendA}</span>
            <span>+</span>
            {showStepAnswer ? <span>{makeTen}</span> : <span className="questionMark">？</span>}
            <span>=</span>
            <span>10</span>
          </div>
        )}

        {phase === "splitIntro" && (
          <div className="stepBridge">
            <strong>{makeTen}</strong>
            <span>
              もう ひとつの {addendB}を<br />
              {makeTen}と？に わけよう！
            </span>
          </div>
        )}

        {phase === "splitOther" && (
          <div className="stepFormula focusFormula">
            <span>{addendB}</span>
            <span>=</span>
            <span>{makeTen}</span>
            <span>+</span>
            {showStepAnswer ? <span>{rest}</span> : <span className="questionMark">？</span>}
          </div>
        )}

        {phase === "showSplit" && (
          <div className="splitVisual">
            <div className="splitSource"><span>{addendB}</span></div>
            <span className="arrowDown">↓</span>
            <div className="splitFormula"><span className="movedPart">{makeTen}</span> + {rest}</div>
          </div>
        )}

        {phase === "tenMade" && (
          <div className="tenTransform" aria-label={`${addendA}と${makeTen}で10`}>
            <div className="splitComposed">
              <span className="tenPair inline">{addendA} + {makeTen}</span>
              <span> + {rest}</span>
            </div>
            <span className="arrowDown">↓</span>
            <strong>10 + {rest}</strong>
            <span className="helperNote">これで こたえを さがせるよ</span>
          </div>
        )}

        {phase === "finalAnswer" && (
          <div className="stepFormula focusFormula">
            <span>{addendA}</span>
            <span>+</span>
            <span>{addendB}</span>
            <span>=</span>
            <span className="questionMark">？</span>
          </div>
        )}

        {phase === "tenAnswer" && (
          <div className="stepFormula focusFormula">
            <span>10</span>
            <span>+</span>
            <span>{rest}</span>
            <span>=</span>
            {showStepAnswer ? <span>{problem.answer}</span> : <span className="questionMark">？</span>}
          </div>
        )}

        {feedback && (
          <div className={`stepFeedback ${feedback.isCorrect ? "correct" : "miss"}`}>
            <strong>{feedback.isCorrect ? "せいかい！" : "おしい！"}</strong>
            {!feedback.isCorrect && <span>こたえは{feedback.correctAnswer}だよ</span>}
            <BigButton label="つぎへ" onClick={goNextStep} />
          </div>
        )}
      </div>

      {!feedback && phase === "makeTen" && (
        <NumberPad onAnswer={(answer) => answerStep(answer, makeTen, "splitIntro")} />
      )}
      {!feedback && phase === "splitIntro" && (
        <div className="stepActions">
          <BigButton label="つぎへ" onClick={() => setPhase("splitOther")} />
        </div>
      )}
      {!feedback && phase === "splitOther" && (
        <NumberPad onAnswer={(answer) => answerStep(answer, rest, "showSplit")} />
      )}
      {!feedback && phase === "tenAnswer" && (
        <NumberPad onAnswer={(answer) => answerStep(answer, problem.answer, "finalAnswer")} allowExtendedAnswers />
      )}
      {!feedback && phase === "finalAnswer" && (
        <NumberPad onAnswer={onAnswer} allowExtendedAnswers />
      )}
      {!feedback && (phase === "showSplit" || phase === "tenMade") && (
        <div className="stepActions">
          <BigButton
            label="つぎへ"
            onClick={() => setPhase(phase === "showSplit" ? "tenMade" : "tenAnswer")}
          />
        </div>
      )}
    </section>
  );
}

type SubtractionStepPhase =
  | "touchWhole"
  | "splitTeenAnswer"
  | "showTeenSplit"
  | "splitTenIntro"
  | "splitTen"
  | "showTenSplit"
  | "showBuild"
  | "subtractIntro"
  | "showCancel"
  | "remaining"
  | "addRemaining"
  | "finalAnswer";

type SubtractionStepFeedback = {
  isCorrect: boolean;
  correctAnswer: number;
  nextPhase: SubtractionStepPhase;
};

function SubtractionNormalPracticeScreen({
  session,
  problem,
  onAnswer,
  onStopRequest,
}: {
  session: Session;
  problem: MathProblem;
  onAnswer: (answer: number) => void;
  onStopRequest?: () => void;
}) {
  const soundSettings = useContext(SoundSettingsContext);
  const minuend = problem.minuend ?? problem.target;
  const subtrahend = problem.subtrahend ?? problem.shown;
  const ones = minuend - 10;
  const tenRest = 10 - subtrahend;
  const [phase, setPhase] = useState<SubtractionStepPhase>("touchWhole");
  const [feedback, setFeedback] = useState<SubtractionStepFeedback | null>(null);

  useEffect(() => {
    setPhase("touchWhole");
    setFeedback(null);
  }, [problem.id]);

  const answerStep = (selected: number, correctAnswer: number, nextPhase: SubtractionStepPhase) => {
    const isCorrect = selected === correctAnswer;
    if (isCorrect) {
      playSe("stepCorrect", soundSettings);
    }
    setFeedback({ isCorrect, correctAnswer, nextPhase: isCorrect ? nextPhase : phase });
  };

  const goNextStep = () => {
    if (!feedback) return;
    setPhase(feedback.nextPhase);
    setFeedback(null);
  };

  const instruction =
    phase === "touchWhole"
      ? `まずは ${minuend}を わけてみよう`
      : phase === "splitTeenAnswer"
        ? `${minuend}は 10と？に わけよう`
        : phase === "showTeenSplit"
          ? `${minuend}は 10と${ones}に わかれたよ`
          : phase === "splitTenIntro"
            ? `${subtrahend}を ひきたいから 10を ${subtrahend}と？に わけよう`
          : phase === "splitTen"
            ? `10を ${subtrahend}と？に わけよう`
            : phase === "showTenSplit"
              ? `10は ${subtrahend}と${tenRest}に わかれたよ`
              : phase === "showBuild"
                ? `${minuend}は ${subtrahend}と${tenRest}と${ones}で できているよ`
                : phase === "subtractIntro"
                  ? `じゃあ ${subtrahend}を ひくよ！`
                : phase === "showCancel"
                  ? `おなじ${subtrahend}だから きえたね`
                  : phase === "remaining"
                    ? `のこりは ${tenRest}と${ones}`
                    : phase === "addRemaining"
                      ? "のこりを たしてみよう"
                      : "もとの もんだいを といてみよう";
  const showStepAnswer = Boolean(feedback);
  const showOriginalProblemHint = ["splitTeenAnswer", "splitTen", "addRemaining", "finalAnswer"].includes(phase);

  return (
    <section className="playPage practice additionStepPage subtractionStepPage">
      <div className="playTop">
        <div className="playTitle">
          <h1>れんしゅう</h1>
          <span>{COURSE_LABELS[session.courseId]}</span>
        </div>
        <ProblemProgress completed={session.answers.length} total={session.problems.length} />
        {onStopRequest && <button className="practiceStopButton" onClick={onStopRequest}>きゅうけい</button>}
      </div>
      <div className="problemBox additionStepBox">
        <h2>10を つかおう</h2>
        {phase === "touchWhole" ? (
          <div className="formula smallFormula">{minuend} - {subtrahend} = ？</div>
        ) : showOriginalProblemHint ? (
          <div className="originalProblemHint">もとのもんだい：{minuend} - {subtrahend}</div>
        ) : null}
        <p className="stepInstruction">{instruction}</p>

        {phase === "touchWhole" && (
          <button className="baseTouchButton" onClick={() => setPhase("splitTeenAnswer")}>
            {minuend}
          </button>
        )}

        {phase === "splitTeenAnswer" && (
          <div className="stepFormula focusFormula">
            <span>{minuend}</span>
            <span>=</span>
            <span>10</span>
            <span>+</span>
            {showStepAnswer ? <span>{ones}</span> : <span className="questionMark">？</span>}
          </div>
        )}

        {phase === "showTeenSplit" && (
          <div className="splitVisual">
            <div className="splitSource"><span>{minuend}</span></div>
            <span className="arrowDown">↓</span>
            <div className="splitFormula">10 + {ones}</div>
          </div>
        )}

        {phase === "splitTenIntro" && (
          <div className="stepBridge">
            <strong>{subtrahend}</strong>
            <span>
              {subtrahend}を ひきたいから<br />
              10を {subtrahend}と？に わけよう
            </span>
          </div>
        )}

        {phase === "splitTen" && (
          <div className="stepFormula focusFormula">
            <span>10</span>
            <span>=</span>
            <span>{subtrahend}</span>
            <span>+</span>
            {showStepAnswer ? <span>{tenRest}</span> : <span className="questionMark">？</span>}
          </div>
        )}

        {phase === "showTenSplit" && (
          <div className="splitVisual">
            <div className="splitSource"><span>10</span></div>
            <span className="arrowDown">↓</span>
            <div className="splitFormula"><span className="cancelNumber">{subtrahend}</span> + {tenRest}</div>
          </div>
        )}

        {phase === "showBuild" && (
          <div className="subtractionBuildVisual">
            <div className="splitSource"><span>{minuend}</span></div>
            <span className="arrowDown">↓</span>
            <div className="splitFormula">10 + {ones}</div>
            <span className="arrowDown">↓</span>
            <div className="splitFormula"><span className="cancelNumber">{subtrahend}</span> + {tenRest} + {ones}</div>
          </div>
        )}

        {phase === "subtractIntro" && (
          <div className="subtractIntroVisual">
            <strong>{subtrahend}</strong>
            <span>を ひくよ！</span>
          </div>
        )}

        {phase === "showCancel" && (
          <div className="cancelVisual">
            <div className="cancelFormula">
              <span className="cancelNumber cancelOut">{subtrahend}</span>
              <span> + {tenRest} + {ones} - </span>
              <span className="cancelNumber cancelOut">{subtrahend}</span>
            </div>
            <div className="cancelSupport">
              <span>{subtrahend} - {subtrahend} = 0</span>
              <strong>{tenRest} + {ones}</strong>
            </div>
          </div>
        )}

        {phase === "remaining" && (
          <div className="stepFormula focusFormula">
            <span>{tenRest}</span>
            <span>+</span>
            <span>{ones}</span>
          </div>
        )}

        {phase === "addRemaining" && (
          <div className="stepFormula focusFormula">
            <span>{tenRest}</span>
            <span>+</span>
            <span>{ones}</span>
            <span>=</span>
            {showStepAnswer ? <span>{problem.answer}</span> : <span className="questionMark">？</span>}
          </div>
        )}

        {phase === "finalAnswer" && (
          <div className="stepFormula focusFormula">
            <span>{minuend}</span>
            <span>-</span>
            <span>{subtrahend}</span>
            <span>=</span>
            <span className="questionMark">？</span>
          </div>
        )}

        {feedback && (
          <div className={`stepFeedback ${feedback.isCorrect ? "correct" : "miss"}`}>
            <strong>{feedback.isCorrect ? "せいかい！" : "おしい！"}</strong>
            {!feedback.isCorrect && <span>こたえは{feedback.correctAnswer}だよ</span>}
            <BigButton label="つぎへ" onClick={goNextStep} />
          </div>
        )}
      </div>

      {!feedback && phase === "splitTeenAnswer" && (
        <NumberPad onAnswer={(answer) => answerStep(answer, ones, "showTeenSplit")} />
      )}
      {!feedback && phase === "showTeenSplit" && (
        <div className="stepActions">
          <BigButton label="つぎへ" onClick={() => setPhase("splitTenIntro")} />
        </div>
      )}
      {!feedback && phase === "splitTenIntro" && (
        <div className="stepActions">
          <BigButton label="つぎへ" onClick={() => setPhase("splitTen")} />
        </div>
      )}
      {!feedback && phase === "splitTen" && (
        <NumberPad onAnswer={(answer) => answerStep(answer, tenRest, "showTenSplit")} />
      )}
      {!feedback && (phase === "showTenSplit" || phase === "showBuild" || phase === "subtractIntro" || phase === "showCancel" || phase === "remaining") && (
        <div className="stepActions">
          <BigButton
            label="つぎへ"
            onClick={() =>
              setPhase(
                phase === "showTenSplit"
                  ? "showBuild"
                  : phase === "showBuild"
                    ? "subtractIntro"
                    : phase === "subtractIntro"
                      ? "showCancel"
                      : phase === "showCancel"
                        ? "remaining"
                        : "addRemaining",
              )
            }
          />
        </div>
      )}
      {!feedback && phase === "addRemaining" && (
        <NumberPad onAnswer={(answer) => answerStep(answer, problem.answer, "finalAnswer")} />
      )}
      {!feedback && phase === "finalAnswer" && (
        <NumberPad onAnswer={onAnswer} />
      )}
    </section>
  );
}

function AnswerScreen({
  mode,
  courseId,
  answerState,
  completedCount,
  total,
  onNext,
}: {
  mode: PlayMode;
  courseId: LearningCourseId;
  answerState: AnswerState;
  completedCount: number;
  total: number;
  onNext: () => void;
}) {
  const { problem, isCorrect } = answerState;
  // TODO: 回答後の切り替えに、正解のキラッと感やドット追加の軽い演出を足す。
  return (
    <section className={`page answerPage ${isCorrect ? "answerCorrect" : "answerMiss"}`}>
      <ProblemProgress completed={completedCount} total={total} />
      <span className="answerCourseLabel">{COURSE_LABELS[courseId]}</span>
      <h1>{isCorrect ? "せいかい！" : "おしい！"}</h1>
      {mode === "practice" && (problem.kind !== "subtraction" || courseId === "subtraction-beginner") && <DotModel problem={problem} reveal />}
      {isCorrect ? (
        <p className="lead">{getCorrectPhrase(problem)}</p>
      ) : (
        <p className="lead">こたえは{problem.answer}だよ<br />{getCorrectPhrase(problem).replace("！", "だよ")}</p>
      )}
      <BigButton label="つぎへ" onClick={onNext} />
    </section>
  );
}

function ResultScreen({
  result,
  onReward,
  onRetry,
  onHome,
}: {
  result: SessionResult;
  onReward: () => void;
  onRetry: () => void;
  onHome: () => void;
}) {
  const stars = Array.from({ length: result.total }, (_, index) => (index < result.correctCount ? "★" : "☆")).join(" ");
  const isPerfectExam = result.mode === "exam" && result.wasPerfect;
  const isNoRewardExam = result.mode === "exam" && !result.rewardEligible;
  const hasSecondaryRewards =
    result.leveledUp ||
    result.ticketIssued ||
    result.reachedMaster ||
    result.unlockedCourseIds.length > 0 ||
    result.rainbowShardsEarned > 0;
  return (
    <Page title="5もん おわり！" className="resultPage">
      <div className="resultStars">{stars}</div>
      <p className="lead">
        {isPerfectExam ? "5もん ぜんぶ せいかい！" : `5もんのうち ${result.correctCount}もん せいかい！`}
      </p>
      {result.mode === "practice" ? (
        <p>よく がんばったね！<br />モンスターを ゲットしよう！</p>
      ) : isNoRewardExam ? (
        <p>
          今回はここまで<br />
          ほうしゅうは なしだよ<br />
          また ちょうせんしてね
        </p>
      ) : isPerfectExam ? (
        <p>ほんばんクリア！</p>
      ) : (
        <p>あとすこし！<br />また チャレンジしよう！</p>
      )}
      {hasSecondaryRewards && (
        <div className="resultRewardSummary" aria-label="もらったもの">
          {result.leveledUp && (
            <div className="resultRewardChip levelUpNotice">
              <strong>レベルアップ！</strong>
              <span>5もんクリア</span>
            </div>
          )}
          {result.ticketIssued && (
            <div className="resultRewardChip ticketWin">
              <TicketIcon />
              <span>チケット ゲット！</span>
            </div>
          )}
          {result.reachedMaster && (
            <div className="resultRewardChip">
              <strong>{COURSE_LABELS[result.courseId]} マスター！</strong>
            </div>
          )}
          {result.unlockedCourseIds.length > 0 && (
            <div className="resultRewardChip unlockNotice">
              <strong>あたらしいもんだい！</strong>
              <span>{result.unlockedCourseIds.map((courseId) => COURSE_LABELS[courseId]).join("、")}で あそべるよ</span>
            </div>
          )}
          {result.rainbowShardsEarned > 0 && (
            <div className="resultRewardChip rainbowShardNotice">
              <strong>にじのかけら</strong>
              <span>+{result.rainbowShardsEarned}</span>
              <small>10こで スペシャルモンスターに あえるよ</small>
            </div>
          )}
        </div>
      )}
      {result.rewardEligible && (
        <div className="resultMonsterCallout">
          <strong>モンスターが あらわれた！</strong>
        </div>
      )}
      <div className="buttonRow">
        {!result.rewardEligible && <BigButton label="もういちど" onClick={onRetry} variant="quiet" sound="confirm" />}
        {result.rewardEligible ? (
          <BigButton label="モンスターをみにいく" onClick={onReward} sound="confirm" />
        ) : (
          <BigButton label="はじめにもどる" onClick={onHome} />
        )}
      </div>
    </Page>
  );
}

function HomePokemonCompanion({ data }: { data: GameData }) {
  const ownedPokemon = Object.values(data.pokemonCards)
    .filter((card) => card.owned)
    .map((card) => getPokemonById(card.pokemonId))
    .filter(Boolean) as PokemonData[];
  const ownedKey = ownedPokemon.map((pokemon) => pokemon.id).join(",");
  const [selectedPokemonId, setSelectedPokemonId] = useState<number | null>(null);

  useEffect(() => {
    if (ownedPokemon.length === 0) {
      setSelectedPokemonId(null);
      return;
    }
    setSelectedPokemonId(ownedPokemon[Math.floor(Math.random() * ownedPokemon.length)].id);
  }, [ownedKey]);

  const pokemon = selectedPokemonId ? getPokemonById(selectedPokemonId) : undefined;

  return (
    <section className="homeCompanion" aria-label="きょうの なかま">
      {pokemon ? (
        <>
          <div className="homeCompanionStage" aria-hidden="true">
            <span className="homeMonsterBall" />
            <span className="homeCompanionFlash" />
          </div>
          <div className="homePokemonAppear">
            <PokemonVisual pokemon={pokemon} className="homeCompanionVisual" />
            <span className="homePokemonShadow" />
          </div>
          <div className="homeCompanionName">
            <strong>{pokemon.nameJa}</strong>
          </div>
        </>
      ) : (
        <div className="homeCompanionEmpty">
          <span className="homeMonsterBall idle" aria-hidden="true" />
          <strong>れんしゅうすると モンスターに あえるよ</strong>
        </div>
      )}
    </section>
  );
}

function RewardScreen({
  data,
  reward,
  result,
  onNext,
  onRetry,
  onShiny,
  onEvolve,
}: {
  data: GameData;
  reward: RewardState;
  result: SessionResult | null;
  onNext: () => void;
  onRetry: () => void;
  onShiny: () => void;
  onEvolve: () => void;
}) {
  const candyTotal = getCandyCountForPokemon(data, reward.pokemon);
  const cardLevel = getCardLevel(data, reward.pokemon);
  const cardLevelCandyCost = getCardLevelCandyCost(data, reward.pokemon);
  const shinyMissing = Math.max(0, cardLevelCandyCost - candyTotal);
  const canShinyUpgrade = canLevelUpCard(reward.pokemon, data);
  const evolutionOptions = getEvolutionOptions(reward.pokemon);
  const unownedEvolutionOptions = evolutionOptions.filter((option) => !isGrowthTargetOwned(data, option));
  const availableEvolution = evolutionOptions.find((option) => canUseEvolutionOption(data, option));
  const evolutionMissing =
    unownedEvolutionOptions.length > 0
      ? Math.min(...unownedEvolutionOptions.map((option) => Math.max(0, option.candyCost - getCandyCountForEvolution(data, option))))
      : 0;
  const allEvolutionTargetsOwned = evolutionOptions.length > 0 && unownedEvolutionOptions.length === 0;
  const hasKiraPath = cardLevel < CARD_LEVEL_MAX;
  const hasGrowthPath = hasKiraPath || evolutionOptions.length > 0;
  return (
    <Page title="モンスターが あらわれた！" className={`rewardPage ${reward.isFirstCatch ? "firstCatch" : "repeatCatch"}`}>
      <div className="pokemonPrize sparkleCard">
        <PokemonVisual pokemon={reward.pokemon} className="pokemonSymbol" />
        <h2>{reward.isFirstCatch ? `${reward.pokemon.nameJa}を つかまえた！` : `また ${reward.pokemon.nameJa}に あえた！`}</h2>
        <small className="rewardTypeLine">タイプ：{formatPokemonTypes(reward.pokemon)}</small>
      </div>
      {reward.isFirstCatch ? (
        <p className="lead">
          あたらしい モンスターに あえた！<br />
          {reward.pokemon.nameJa}が モンスターずかんに とうろくされたよ！
        </p>
      ) : (
        <p className="lead">
          {reward.pokemon.nameJa}の アメが ふえたよ！<br />
          キラや しんかに ちかづいたよ！
        </p>
      )}
      {result?.mode === "exam" && result.wasPerfect && <p className="rewardBoost">ぜんもん せいかい！ アメが ググンと ふえた！</p>}
      <p className="candyLine">
        {TYPE_LABELS[reward.pokemon.primaryType]}のアメ +{reward.candyAmount}
        <span>いま {candyTotal}こ</span>
      </p>
      <div className="rewardGrowthPanel">
        {canShinyUpgrade ? (
          <div className="rewardGrowthItem ready">
            <span>キラに できるよ！</span>
            <button onClick={onShiny}>キラレベルアップ！</button>
          </div>
        ) : hasKiraPath ? (
          <div className="rewardGrowthItem">
            <span>あと{shinyMissing}こで キラにできるよ</span>
          </div>
        ) : null}
        {availableEvolution ? (
          <div className="rewardGrowthItem ready">
            <span>しんかできるよ！</span>
            <button onClick={onEvolve}>しんかする！</button>
          </div>
        ) : allEvolutionTargetsOwned ? (
          <div className="rewardGrowthItem completed">
            <span>しんかずみ</span>
          </div>
        ) : evolutionOptions.length > 0 ? (
          <div className="rewardGrowthItem">
            <span>あと{evolutionMissing}こで しんかできるよ</span>
          </div>
        ) : null}
        {hasGrowthPath && <p className="rewardLaterHint">あとで モンスターずかんからも できるよ</p>}
      </div>
      <div className="buttonRow rewardBottomActions">
        <BigButton label="もういちど" onClick={onRetry} variant="quiet" sound="confirm" />
        <BigButton label={hasGrowthPath ? "あとで" : "つぎへ"} onClick={onNext} />
      </div>
    </Page>
  );
}

function PokedexScreen({
  data,
  onSelectPokemon,
  onSelectRegion,
  onSelectActionFilter,
  onHome,
}: {
  data: GameData;
  onSelectPokemon: (pokemonId: number) => void;
  onSelectRegion: (regionId: PokemonRegionId) => void;
  onSelectActionFilter: (filter: Exclude<PokedexActionFilter, "all">) => void;
  onHome: () => void;
}) {
  const recent = (data.recentPokemonIds.map(getPokemonById).filter(Boolean) as PokemonData[]).slice(0, 5);
  const candyEntries = [
    ...PUBLIC_CANDY_TYPES.map((type) => [type, data.candiesByType[type] ?? 0] as const),
    ["special", data.rainbowCandy] as const,
  ].filter(([, count]) => count > 0);
  const [showAllCandies, setShowAllCandies] = useState(false);
  const visibleCandies = showAllCandies ? candyEntries : candyEntries.slice(0, 6);
  const actionSummary = getPokedexActionFilterSummary(data);
  return (
    <Page title="モンスターずかん" className="pokedexPage">
      <div className="pokedexSummary">
        <section className="pokedexPanel">
          <h2>さいきんゲット</h2>
          <div className="recentRow">
            {recent.length === 0 ? (
              <span>まだ いないよ</span>
            ) : (
              recent.map((pokemon) => (
                <button key={pokemon.id} className="recentChip" onClick={() => onSelectPokemon(pokemon.id)}>
                  <PokemonVisual pokemon={pokemon} className="recentPokemonVisual" />
                  <span>{pokemon.nameJa}</span>
                </button>
              ))
            )}
          </div>
        </section>
        <section className="pokedexPanel candyPanel">
          <h2>もっているアメ</h2>
          <div className={`candyList ${showAllCandies ? "expanded" : ""}`}>
            {candyEntries.length === 0 ? (
              <span>まだ アメは ないよ</span>
            ) : (
              visibleCandies.map(([type, count]) => (
                <span key={type} className={`candyChip ${TYPE_META[type].chipClass}`}>
                  <TypeCandyIcon type={type} />
                  <span>{getCandyDisplayLabel(type)}</span>
                  <strong>{count}</strong>
                </span>
              ))
            )}
          </div>
          {candyEntries.length > 6 && (
            <button className="tinyTextButton" onClick={() => setShowAllCandies((current) => !current)}>
              {showAllCandies ? "すこしだけ" : "もっとみる"}
            </button>
          )}
        </section>
      </div>
      <section className="pokedexActionShortcuts" aria-label="できること">
        <h2>できること</h2>
        <div className="pokedexShortcutRow">
          {POKEDEX_ACTION_FILTERS.filter(
            (filter): filter is { id: Exclude<PokedexActionFilter, "all">; label: string } => filter.id !== "all",
          ).map((filter) => (
            <button
              key={filter.id}
              className="pokedexShortcutButton"
              onClick={() => onSelectActionFilter(filter.id)}
            >
              <span>{filter.label}</span>
              <small>{actionSummary[filter.id]}</small>
            </button>
          ))}
        </div>
      </section>
      <section className="pokedexRegionChooser">
        <h2>モンスターを えらぼう</h2>
        <div className="regionGrid">
          {POKEDEX_REGIONS.map((region) => {
            const ownedCount = getPokemonByRegion(region.id).filter((pokemon) => data.pokemonCards[String(pokemon.id)]?.owned)
              .length;
            return (
              <button key={region.id} className="regionCard" onClick={() => onSelectRegion(region.id)}>
                <strong>{region.nameJa}</strong>
                <span>
                  {ownedCount} / {region.totalCount}
                </span>
              </button>
            );
          })}
        </div>
      </section>
      <SmallButton label="はじめにもどる" onClick={onHome} />
    </Page>
  );
}

function PokedexActionFilterScreen({
  data,
  filter,
  onSelect,
  onBack,
}: {
  data: GameData;
  filter: Exclude<PokedexActionFilter, "all">;
  onSelect: (id: number) => void;
  onBack: () => void;
}) {
  const filterLabel = POKEDEX_ACTION_FILTERS.find((entry) => entry.id === filter)?.label ?? "モンスターずかん";
  const cards = getAllPokedexPokemon().map((pokemon) => ({
    pokemon,
    card: data.pokemonCards[String(pokemon.id)],
  }));
  const filteredCards = cards.filter(({ pokemon, card }) => {
    if (filter === "owned") return Boolean(card?.owned);
    if (filter === "canKiraUpgrade") return canLevelUpCard(pokemon, data);
    return canEvolve(pokemon, data);
  });
  const emptyMessage =
    filter === "owned"
      ? "まだ いないよ"
      : filter === "canKiraUpgrade"
        ? "キラにできる モンスターは まだいないよ"
        : "しんかできる モンスターは まだいないよ";
  const resultSizeClass = filteredCards.length <= 4 ? "fewResults" : "manyResults";

  return (
    <Page title={filterLabel} className={`pokedexPage pokedexRegionPage pokedexActionResultPage ${resultSizeClass}`}>
      <p className="regionProgress">{filteredCards.length}ひき</p>
      {filteredCards.length === 0 ? (
        <div className="pokedexEmptyState">{emptyMessage}</div>
      ) : (
        <div className="pokedexGrid">
          {filteredCards.map(({ pokemon, card }) => {
            const hasNotice = card?.owned && (canUseAnyGrowthOption(pokemon, data) || canLevelUpCard(pokemon, data));
            const cardLevel = getCardLevel(data, pokemon);
            const specialLabel = card?.owned ? getSpecialPokemonLabel(pokemon) : null;
            return (
              <button
                key={pokemon.id}
                className={`pokemonCard ${card?.owned ? `owned kiraPersistentCard ${getKiraThemeClass(cardLevel)}` : ""} ${specialLabel ? "specialPokemonCard" : ""}`}
                onClick={() => onSelect(pokemon.id)}
              >
                {specialLabel && <span className="specialCardAura" aria-hidden="true" />}
                {hasNotice && <span className="cardNotice" aria-label="おしらせ">!</span>}
                {specialLabel && <span className="specialMiniBadge">{specialLabel}</span>}
                {card?.owned ? <PokemonVisual pokemon={pokemon} className="miniSymbol" /> : <span className="miniSymbol">？</span>}
                {card?.owned && cardLevel > 0 && (
                  <span className="kiraMiniBadge">キラ Lv.{formatKiraLevel(cardLevel)}</span>
                )}
                <strong>{card?.owned ? pokemon.nameJa : "？？？"}</strong>
                <small>{card?.owned ? formatPokemonTypes(pokemon) : "タイプ？？？"}</small>
                <small>{card?.owned ? `キラ Lv.${formatKiraLevel(cardLevel)}` : "キラ Lv.？"}</small>
                <small>{card?.owned ? `${card.obtainedCount}ひき` : "まだ"}</small>
              </button>
            );
          })}
        </div>
      )}
      <SmallButton label="もどる" onClick={onBack} />
    </Page>
  );
}

function PokedexRegionScreen({
  data,
  regionId,
  onSelect,
  onBack,
}: {
  data: GameData;
  regionId: PokemonRegionId;
  onSelect: (id: number) => void;
  onBack: () => void;
}) {
  const [activeFilter, setActiveFilter] = useState<PokedexActionFilter>("all");
  const region = getRegionById(regionId);
  const cards = getPokemonByRegion(regionId).map((pokemon) => ({
    pokemon,
    card: data.pokemonCards[String(pokemon.id)],
  }));
  const ownedCount = cards.filter(({ card }) => card?.owned).length;
  const filterCounts: Record<PokedexActionFilter, number> = {
    all: cards.length,
    owned: ownedCount,
    canKiraUpgrade: cards.filter(({ pokemon }) => canLevelUpCard(pokemon, data)).length,
    canEvolve: cards.filter(({ pokemon }) => canEvolve(pokemon, data)).length,
  };
  const filteredCards = cards.filter(({ pokemon, card }) => {
    if (activeFilter === "owned") return Boolean(card?.owned);
    if (activeFilter === "canKiraUpgrade") return canLevelUpCard(pokemon, data);
    if (activeFilter === "canEvolve") return canEvolve(pokemon, data);
    return true;
  });
  const emptyMessage =
    activeFilter === "owned"
      ? "まだ いないよ"
      : activeFilter === "canKiraUpgrade"
        ? "キラにできる モンスターは まだいないよ"
        : activeFilter === "canEvolve"
          ? "しんかできる モンスターは まだいないよ"
          : "まだ いないよ";
  return (
    <Page title={region?.nameJa ?? "モンスターずかん"} className="pokedexPage pokedexRegionPage">
      <p className="regionProgress">
        {ownedCount} / {region?.totalCount ?? cards.length}
      </p>
      <div className="pokedexFilterRow" aria-label="モンスターずかんフィルター">
        {POKEDEX_ACTION_FILTERS.map((filter) => (
          <button
            key={filter.id}
            className={`pokedexFilterButton ${activeFilter === filter.id ? "active" : ""}`}
            onClick={() => setActiveFilter(filter.id)}
            aria-pressed={activeFilter === filter.id}
          >
            <span>{filter.label}</span>
            <small>{filterCounts[filter.id]}</small>
          </button>
        ))}
      </div>
      {filteredCards.length === 0 ? (
        <div className="pokedexEmptyState">{emptyMessage}</div>
      ) : (
        <div className="pokedexGrid">
          {filteredCards.map(({ pokemon, card }) => {
          const hasNotice = card?.owned && (canUseAnyGrowthOption(pokemon, data) || canLevelUpCard(pokemon, data));
          const cardLevel = getCardLevel(data, pokemon);
          const specialLabel = card?.owned ? getSpecialPokemonLabel(pokemon) : null;
          return (
            <button
              key={pokemon.id}
              className={`pokemonCard ${card?.owned ? `owned kiraPersistentCard ${getKiraThemeClass(cardLevel)}` : ""} ${specialLabel ? "specialPokemonCard" : ""}`}
              onClick={() => onSelect(pokemon.id)}
            >
              {specialLabel && <span className="specialCardAura" aria-hidden="true" />}
              {hasNotice && <span className="cardNotice" aria-label="おしらせ">!</span>}
              {specialLabel && <span className="specialMiniBadge">{specialLabel}</span>}
              {card?.owned ? <PokemonVisual pokemon={pokemon} className="miniSymbol" /> : <span className="miniSymbol">？</span>}
              {card?.owned && cardLevel > 0 && (
                <span className="kiraMiniBadge">キラ Lv.{formatKiraLevel(cardLevel)}</span>
              )}
              <strong>{card?.owned ? pokemon.nameJa : "？？？"}</strong>
              <small>{card?.owned ? formatPokemonTypes(pokemon) : "タイプ？？？"}</small>
              <small>{card?.owned ? `キラ Lv.${formatKiraLevel(cardLevel)}` : "キラ Lv.？"}</small>
              <small>{card?.owned ? `${card.obtainedCount}ひき` : "まだ"}</small>
            </button>
          );
          })}
        </div>
      )}
      <SmallButton label="もどる" onClick={onBack} />
    </Page>
  );
}

function TypeCandyIcon({ type }: { type: PokemonType }) {
  return (
    <span className="candyIcon" aria-label={`${getCandyDisplayLabel(type)}のアメ`}>
      <svg viewBox="0 0 32 32" role="img" focusable="false">
        {type === "normal" && <circle cx="16" cy="16" r="9" />}
        {type === "fire" && <path d="M16 29c-5.2 0-9-3.6-9-8.6 0-3.8 2.5-6.5 5.2-9.5 1.4-1.6 2.9-3.5 3.7-6.1 4 2.8 4.7 6.2 4.4 8.9 1.4-1 2.2-2.3 2.7-3.7 1.9 2.3 2.9 5 2.9 8 0 6.3-4.2 11-9.9 11Zm.2-4.5c2.3 0 4-1.5 4-3.7 0-2.1-1.4-3.7-3.2-5.8-.4 1.9-1.4 3.2-2.4 4.4-.9 1.1-1.7 2-1.7 3.1 0 1.2 1.2 2 3.3 2Z" />}
        {type === "water" && <path d="M16 3c4.8 6.1 8 10.4 8 15.1 0 5-3.4 8.9-8 8.9s-8-3.9-8-8.9C8 13.4 11.2 9.1 16 3Z" />}
        {type === "grass" && <path d="M26.5 5.5C16.6 5.8 8.3 10.8 7 19.1c-.7 4.1 1.8 7.2 5.7 7.2 8.5 0 13-10.3 13.8-20.8Zm-15 17.2c2.4-5.4 6.2-9.1 11.3-12.2-3.8 4.2-6.3 8.4-7.9 13.5-1.4.3-2.6-.1-3.4-1.3Z" />}
        {type === "light" && <path d="m16 3 3.1 8.8 9.4.2-7.5 5.7 2.7 9-7.7-5.3-7.7 5.3 2.7-9L3.5 12l9.4-.2L16 3Z" />}
        {type === "special" && <path d="M16 3c3.2 4.8 7.1 7 12 7-2.8 3.7-2.8 8.3 0 12-4.9 0-8.8 2.2-12 7-3.2-4.8-7.1-7-12-7 2.8-3.7 2.8-8.3 0-12 4.9 0 8.8-2.2 12-7Zm0 8.2A4.8 4.8 0 1 0 16 20.8a4.8 4.8 0 0 0 0-9.6Z" />}
        {type === "electric" && <path d="M19 1 6 18h8l-3 13 15-19h-8l1-11Z" />}
        {type === "ice" && <path d="M15 3h2v8l6-6 1.4 1.4-6 6H27v2h-8.6l6.1 6.1-1.4 1.4L17 15.8V29h-2V15.8l-6.1 6.1-1.4-1.4 6.1-6.1H5v-2h8.6l-6-6L9 5l6 6V3Z" />}
        {type === "fighting" && <path d="M10 13V8.5a2 2 0 0 1 4 0V12h1V6.8a2 2 0 0 1 4 0V12h1V8.5a2 2 0 0 1 4 0V18c0 6-3.8 10-9.2 10H13c-4.4 0-7-2.7-7-7v-5.5a2 2 0 0 1 4 0V18h1v-5Z" />}
        {type === "poison" && <path d="M16 3c4.5 5.2 7 8.9 7 12.8 0 4.5-3.1 7.7-7 7.7s-7-3.2-7-7.7C9 11.9 11.5 8.2 16 3Zm-6 20h12v4H10v-4Z" />}
        {type === "ground" && <path d="M4 25h24L21 9l-4 8-3-5-4 8-2-3-4 8Z" />}
        {type === "flying" && <path d="M5 19c7.7-9.4 15.2-12.9 23-13-1.8 3.9-5.9 8-11 10.5 3 .2 5.3-.2 7.6-1.2C20.8 20.4 14.5 24 7 25c2.2-1.8 3.6-3.7 4.3-5.8-2.2.5-4.2.5-6.3-.2Z" />}
        {type === "psychic" && <path d="M16 5c6 0 10 3.8 10 8.7 0 6.5-6.7 10.3-12.2 8.1-3.1-1.3-4.2-4.6-2.6-7.1 1.8-2.9 6.6-3.3 8.6-.7-2.8-.9-5.1-.2-5.9 1.3-.7 1.3 0 2.7 1.4 3.3 3.3 1.3 7.1-1.1 7.1-4.8 0-3.1-2.6-5.4-6.4-5.4-4.9 0-8.4 3.6-8.4 8.3 0 5.7 5 9.4 11.8 8.2-7.9 3.2-15.4-.9-15.4-8.4C4 9.8 9 5 16 5Z" />}
        {type === "bug" && <path d="M10 12 6 8l1.6-1.6 4.1 4.1A8 8 0 0 1 15 9V5h2v4c1.2.1 2.3.5 3.3 1.1l4.1-4.1L26 7.6 22 12a10 10 0 0 1 1 4.5C23 23 20.2 28 16 28S9 23 9 16.5c0-1.6.4-3.1 1-4.5Zm1.8 7.5h8.4c.1-.7.2-1.4.2-2.2H11.6c0 .8.1 1.5.2 2.2Zm2.2-6a1.4 1.4 0 1 0 0-2.8 1.4 1.4 0 0 0 0 2.8Zm4 0a1.4 1.4 0 1 0 0-2.8 1.4 1.4 0 0 0 0 2.8Z" />}
        {type === "rock" && <path d="M6 12 15 5l10 4 3 10-8 8H9L4 19l2-7Z" />}
        {type === "ghost" && <path d="M7 28V13c0-5.5 3.8-9 9-9s9 3.5 9 9v15l-4-2.4-3.2 2.4-3.3-2.4L11 28l-4-2.4Zm6.2-13.2a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6Zm5.6 0a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6Z" />}
        {type === "dragon" && <path d="M8 25V13l5-8 5 4 6-3-2 7 5 3-6 2 1 8-7-3-7 2Zm6-10 3 1 3-2-4-1-2 2Z" />}
        {type === "dark" && <path d="M16 26c-6.1 0-11-4.8-11-10.6C5 9.5 9.9 5 16 5c3.1 0 5.9 1.1 7.9 3-1.7-.5-3.6-.5-5.5.2-4.1 1.5-6.4 5.6-5.2 9.2 1.2 3.7 5.6 5.6 9.7 4.1 1.6-.6 2.9-1.5 3.9-2.7C25.3 23 21 26 16 26Zm-4-9c2 2.1 5.9 2.1 8 0-.8 3.4-7.2 3.4-8 0Z" />}
        {type === "steel" && <path d="M16 3 27 9v14l-11 6-11-6V9l11-6Zm0 6.2-5.7 3.2v7.2l5.7 3.2 5.7-3.2v-7.2L16 9.2Z" />}
        {type === "fairy" && <path d="m16 4 2.7 7.1 7.6.4-5.9 4.8 2 7.3-6.4-4.1-6.4 4.1 2-7.3-5.9-4.8 7.6-.4L16 4Zm-9 18c-2-2.4-2.1-5 .2-7.4 2.2 2.3 2.2 5.1-.2 7.4Zm18 0c-2.4-2.3-2.4-5.1-.2-7.4 2.3 2.4 2.2 5-.2 7.4Z" />}
      </svg>
    </span>
  );
}

function PokemonVisual({ pokemon, className = "" }: { pokemon: PokemonData; className?: string }) {
  const [hasImageError, setHasImageError] = useState(false);
  const imageSrc = pokemon.officialArtworkUrl ?? pokemon.imageUrl ?? pokemon.spriteUrl;
  useEffect(() => {
    setHasImageError(false);
  }, [pokemon.officialArtworkUrl, pokemon.imageUrl, pokemon.spriteUrl]);
  const showImage = Boolean(imageSrc && !hasImageError);

  return (
    <span className={`pokemonVisual ${className}`} aria-label={pokemon.nameJa}>
      {showImage ? (
        <img src={imageSrc} alt={pokemon.nameJa} onError={() => setHasImageError(true)} />
      ) : (
        <span>{pokemon.symbol}</span>
      )}
    </span>
  );
}

function formatKiraLevel(level: number): string {
  return level >= CARD_LEVEL_MAX ? "MAX" : String(level);
}

function CardLevelStars({
  level,
  previousLevel,
  className = "",
}: {
  level: number;
  previousLevel?: number;
  className?: string;
}) {
  return (
    <span className={`cardStars ${className}`} aria-label={`キラレベル${formatKiraLevel(level)}`}>
      {Array.from({ length: CARD_LEVEL_MAX }, (_, index) => {
        const starLevel = index + 1;
        const filled = starLevel <= level;
        const newlyGained = previousLevel !== undefined && starLevel > previousLevel && starLevel <= level;
        return (
          <span key={starLevel} className={newlyGained ? "newKiraStar" : undefined}>
            {filled ? "★" : "☆"}
          </span>
        );
      })}
    </span>
  );
}

function PokemonDetailScreen({
  data,
  pokemonId,
  onBack,
  onEvolve,
  onShiny,
}: {
  data: GameData;
  pokemonId: number;
  onBack: () => void;
  onEvolve: () => void;
  onShiny: () => void;
}) {
  const pokemon = getPokemonById(pokemonId);
  const card = data.pokemonCards[String(pokemonId)];
  if (!pokemon) return null;
  const owned = Boolean(card?.owned);
  const cardLevel = owned ? getCardLevel(data, pokemon) : 0;
  const kiraThemeClass = getKiraThemeClass(cardLevel);
  const specialLabel = owned ? getSpecialPokemonLabel(pokemon) : null;
  const candyLabel = getCardLevelCandyLabel(pokemon);
  const candyCount = getCandyCountForPokemon(data, pokemon);
  const descriptionJa = pokemon.descriptionJa ?? "モンスターずかん説明は まだないよ";
  const evolutionOptions = getEvolutionOptions(pokemon);
  const unownedEvolutionOptions = evolutionOptions.filter((option) => !isGrowthTargetOwned(data, option));
  const ownedEvolutionOption = evolutionOptions.find((option) => isGrowthTargetOwned(data, option));
  const availableEvolution = unownedEvolutionOptions.find((option) => canUseEvolutionOption(data, option));
  const easiestEvolution = unownedEvolutionOptions.reduce(
    (best, option) => (option.candyCost < best.candyCost ? option : best),
    unownedEvolutionOptions[0],
  );
  const evolutionMissing = easiestEvolution
    ? Math.max(0, easiestEvolution.candyCost - getCandyCountForEvolution(data, easiestEvolution))
    : 0;
  const cardLevelCandyCost = getCardLevelCandyCost(data, pokemon);
  const shinyMissing = Math.max(0, cardLevelCandyCost - candyCount);
  return (
    <Page title={owned ? pokemon.nameJa : "？？？"} className="pokemonDetailPage">
      <div className={`detailCard kiraPersistentCard ${owned ? kiraThemeClass : "kiraLv0"} ${specialLabel ? "specialPokemonDetail" : ""}`}>
        {specialLabel && <span className="specialCardAura" aria-hidden="true" />}
        {owned ? <PokemonVisual pokemon={pokemon} className="detailSymbol" /> : <div className="detailSymbol">？</div>}
        <div className="detailInfo">
          {specialLabel && <span className="specialDetailBadge">{specialLabel}</span>}
          <p className="lead">タイプ：{owned ? formatPokemonTypes(pokemon) : "？？？"}</p>
          <p>キラレベル：{owned ? <CardLevelStars level={cardLevel} /> : "？"}</p>
          <p>{owned ? candyLabel : "アメ"}：{owned ? candyCount : "？"}こ</p>
          <div className="pokedexDescriptionBox">
            <strong>モンスターずかん説明</strong>
            <p>{owned ? descriptionJa : "モンスターずかん説明は まだないよ"}</p>
          </div>
          {owned && (
            <div className="detailActions">
              {(easiestEvolution || ownedEvolutionOption) && (
                <div className="growthAction">
                  <button onClick={onEvolve} disabled={!availableEvolution}>
                    {ownedEvolutionOption && !easiestEvolution ? "しんかずみ" : "しんかする"}
                  </button>
                  <span>
                    {ownedEvolutionOption && !easiestEvolution
                      ? `${ownedEvolutionOption.target.nameJa}に しんかしたよ`
                      : !availableEvolution
                      ? `あと${evolutionMissing}こで しんかできるよ`
                      : evolutionOptions.length > 1
                        ? "しんかさきを えらべるよ"
                        : `${easiestEvolution.target.nameJa}に しんかできるよ`}
                  </span>
                </div>
              )}
              <div className="growthAction">
                <button onClick={onShiny} disabled={cardLevel >= CARD_LEVEL_MAX || shinyMissing > 0}>
                  キラカードにする
                </button>
                <span>
                  {cardLevel >= CARD_LEVEL_MAX
                    ? "キラレベル マックス！"
                    : shinyMissing > 0
                      ? `あと${shinyMissing}こで キラにできるよ`
                      : `キラ Lv.${formatKiraLevel(Math.min(CARD_LEVEL_MAX, cardLevel + 1))}に できるよ`}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
      <SmallButton label="もどる" onClick={onBack} />
    </Page>
  );
}

function EvolutionSelectScreen({
  data,
  pokemonId,
  onBack,
  onSelect,
}: {
  data: GameData;
  pokemonId: number;
  onBack: () => void;
  onSelect: (targetPokemonId: number) => void;
}) {
  const pokemon = getPokemonById(pokemonId);
  if (!pokemon) return null;
  const options = getEvolutionOptions(pokemon);
  return (
    <Page title="どのモンスターに しんかする？" className="growthPage">
      <div className="evolutionOptionGrid">
        {options.map((option) => {
          const alreadyOwned = isGrowthTargetOwned(data, option);
          const missing = Math.max(0, option.candyCost - getCandyCountForEvolution(data, option));
          return (
            <button
              key={option.target.id}
              className="evolutionOptionCard"
              onClick={() => onSelect(option.target.id)}
              disabled={alreadyOwned || missing > 0}
            >
              <div className="growthPokemon optionPokemon mysteryPokemon" aria-label="しんかする モンスター">
                ？
              </div>
              <strong>{option.target.nameJa}</strong>
              <span className={`candyChip ${TYPE_META[option.target.primaryType].chipClass}`}>
                <TypeCandyIcon type={option.target.primaryType} />
                <span>{TYPE_LABELS[option.target.primaryType]}</span>
              </span>
              <span>
                {TYPE_LABELS[option.candyType]}のアメ {option.candyCost}こ
              </span>
              {alreadyOwned ? <small>しんかずみ</small> : missing > 0 && <small>あと{missing}こ</small>}
            </button>
          );
        })}
      </div>
      <SmallButton label="もどる" onClick={onBack} />
    </Page>
  );
}

function EvolutionConfirmScreen({
  data,
  pokemonId,
  targetPokemonId,
  onCancel,
  onConfirm,
}: {
  data: GameData;
  pokemonId: number;
  targetPokemonId: number;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const pokemon = getPokemonById(pokemonId);
  const option = pokemon ? getEvolutionOptions(pokemon).find(({ target }) => target.id === targetPokemonId) : undefined;
  const target = option?.target;
  if (!pokemon || !option || !target) return null;
  return (
    <Page title="しんかする？" className="growthPage">
      <div className="growthCard">
        <div className="growthSymbols">
          <PokemonVisual pokemon={pokemon} className="growthPokemon before" />
          <strong>→</strong>
          <div className="growthPokemon mysteryPokemon" aria-label="しんかする モンスター">
            ？
          </div>
        </div>
        <p>{TYPE_LABELS[option.candyType]}のアメを {option.candyCost}こ つかって</p>
        <p>{pokemon.nameJa}を {target.nameJa}に</p>
        <p className="lead">しんかさせる？</p>
      </div>
      <div className="buttonRow">
        <BigButton label="やめる" onClick={onCancel} variant="quiet" />
        <BigButton label="しんかする" onClick={onConfirm} sound="confirm" />
      </div>
    </Page>
  );
}

function EvolutionResultScreen({ result, onNext }: { result: EvolutionResultState; onNext: () => void }) {
  const toPokemon = getPokemonById(result.toPokemonId);
  return (
    <Page title="しんか！" className="growthPage growthResultPage">
      <div className="growthCard evolutionSuccessCard sparkleCard">
        {toPokemon && <PokemonVisual pokemon={toPokemon} className="growthPokemon evolved resultPokemon" />}
        <strong className="evolvedName">{result.toName}</strong>
        <p className="lead">{result.fromName}は {result.toName}に しんかした！</p>
        <p>{result.toName}が モンスターずかんに とうろくされたよ！</p>
      </div>
      <BigButton label="つぎへ" onClick={onNext} />
    </Page>
  );
}

function ShinyConfirmScreen({
  data,
  pokemonId,
  onCancel,
  onConfirm,
}: {
  data: GameData;
  pokemonId: number;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const pokemon = getPokemonById(pokemonId);
  if (!pokemon) return null;
  const cost = getCardLevelCandyCost(data, pokemon);
  const nextLevel = Math.min(CARD_LEVEL_MAX, getCardLevel(data, pokemon) + 1);
  const nextThemeClass = getKiraThemeClass(nextLevel);
  const candyLabel = getCardLevelCandyLabel(pokemon);
  return (
    <Page title="キラレベルアップ？" className="growthPage">
      <div className={`growthCard kiraPersistentCard ${nextThemeClass}`}>
        <div className="growthSymbols">
          <PokemonVisual pokemon={pokemon} className="growthPokemon shinyPreview" />
          <strong>✨</strong>
        </div>
        <p>{candyLabel}を {cost}こ つかって</p>
        <p>{pokemon.nameJa}を</p>
        <p className="lead">キラ Lv.{nextLevel}にする？</p>
      </div>
      <div className="buttonRow">
        <BigButton label="やめる" onClick={onCancel} variant="quiet" />
        <BigButton label="キラにする" onClick={onConfirm} sound="confirm" />
      </div>
    </Page>
  );
}

function ShinyResultScreen({ result, onNext }: { result: ShinyResultState; onNext: () => void }) {
  const pokemon = getPokemonById(result.pokemonId);
  const levelClass = getKiraThemeClass(result.level);
  const isMax = result.level >= CARD_LEVEL_MAX;
  return (
    <Page title={isMax ? "キラレベル MAX！" : "キラレベルアップ！"} className={`growthPage growthResultPage kiraStage ${levelClass}`}>
      <div className={`growthCard shinySuccessCard sparkleCard kiraLevelUpCard ${levelClass}`}>
        {pokemon && (
          <div className={`shinyCardPreview kiraCardPreview ${levelClass}`}>
            <span className="kiraGlowRing" aria-hidden="true" />
            <PokemonVisual pokemon={pokemon} className="growthPokemon shinyPreview" />
            <strong className="kiraLevelBadge">キラ Lv.{formatKiraLevel(result.level)}</strong>
            <div className="shinyLevelChange kiraLevelChange">
              <span>キラ Lv.{formatKiraLevel(result.previousLevel)}</span>
              <strong>→</strong>
              <span>Lv.{formatKiraLevel(result.level)}</span>
            </div>
            <CardLevelStars level={result.level} previousLevel={result.previousLevel} className="kiraStars" />
          </div>
        )}
        <p className="lead">{result.pokemonName}の キラレベルが あがった！</p>
        <p>{isMax ? "すごく キラキラに なったよ！" : "もっと キラキラに なったよ！"}</p>
      </div>
      <BigButton label="つぎへ" onClick={onNext} />
    </Page>
  );
}

function KiraCardPreviewScreen({ preview, onNext }: { preview: KiraCardPreviewState; onNext: () => void }) {
  const pokemon = getPokemonById(preview.pokemonId);
  if (!pokemon) return null;
  const levelClass = getKiraThemeClass(preview.level);
  const isMax = preview.level >= CARD_LEVEL_MAX;

  return (
    <Page title={isMax ? "キラ Lv.MAX！" : `キラ Lv.${preview.level}`} className={`growthPage growthResultPage kiraStage ${levelClass}`}>
      <div className={`growthCard shinySuccessCard sparkleCard kiraLevelUpCard ${levelClass}`}>
        <div className={`shinyCardPreview kiraCardPreview ${levelClass}`}>
          <span className="kiraGlowRing" aria-hidden="true" />
          <PokemonVisual pokemon={pokemon} className="growthPokemon shinyPreview" />
          <strong className="kiraLevelBadge">キラ Lv.{formatKiraLevel(preview.level)}</strong>
          <CardLevelStars level={preview.level} className="kiraStars" />
        </div>
        <p className="lead">{pokemon.nameJa}の キラカード！</p>
        <p>{isMax ? "キラレベル MAX！" : "キラキラしてるね！"}</p>
      </div>
      <BigButton label="つぎへ" onClick={onNext} />
    </Page>
  );
}

function getKiraThemeClass(level: number): string {
  const visualLevel = clampKiraLevel(level);
  if (visualLevel >= CARD_LEVEL_MAX) return "kiraMax";
  if (visualLevel === 4) return "kiraStrongGold";
  if (visualLevel === 3) return "kiraLightGold";
  if (visualLevel === 2) return "kiraSilver";
  if (visualLevel === 1) return "kiraBronze";
  return "kiraLv0";
}

function NoticesScreen({ onHome }: { onHome: () => void }) {
  return (
    <Page title="おしらせ" className="noticesPage">
      <div className="noticesLayout">
        <section className="latestNoticeCard" aria-labelledby="latestNoticeTitle">
          <span className="noticeVersion">{CURRENT_NOTICE_VERSION}</span>
          <h2 id="latestNoticeTitle">あたらしくなったよ！</h2>
          <ul>
            {latestNoticeItems.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
        <section className="noticeHistoryPanel" aria-labelledby="noticeHistoryTitle">
          <h2 id="noticeHistoryTitle">アップデート履歴</h2>
          <div className="noticeHistoryList">
            {updateNoticeEntries.map((entry) => (
              <article key={entry.version} className="noticeHistoryCard">
                <h3>
                  <span>{entry.version}</span>
                  {entry.title}
                </h3>
                <ul>
                  {entry.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>
      </div>
      <SmallButton label="ホームへ" onClick={onHome} />
    </Page>
  );
}

function TicketsScreen({
  data,
  onUse,
  onPractice,
  onExam,
  onHome,
}: {
  data: GameData;
  onUse: (rewardText: string) => void;
  onPractice: () => void;
  onExam: () => void;
  onHome: () => void;
}) {
  const canTryExamToday =
    !data.dailyState.examLockedForToday &&
    !data.dailyState.ticketIssuedToday &&
    !data.dailyState.leveledUpToday &&
    !data.courseProgress["make-number"].mastered;
  return (
    <Page title="ごほうびチケット" className="ticketsPage">
      {data.tickets.length === 0 ? (
        <div className="ticketEmpty">
          <p className="lead">まだ チケットは ないよ</p>
          {canTryExamToday ? (
            <>
              <p>ほんばんを クリアして<br />レベルアップを めざそう！</p>
              <BigButton label="ほんばんに チャレンジ！" onClick={onExam} className="ticketChallengeButton" sound="confirm" />
              <div className="buttonRow compactActions">
                <BigButton label="れんしゅうする" onClick={onPractice} variant="quiet" />
                <BigButton label="はじめにもどる" onClick={onHome} variant="quiet" />
              </div>
            </>
          ) : (
            <>
              <p>きょうは おしまい</p>
              <p>また あした あそべるよ</p>
              <div className="buttonRow compactActions">
                <BigButton label="れんしゅうする" onClick={onPractice} variant="quiet" />
                <BigButton label="はじめにもどる" onClick={onHome} variant="quiet" />
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="ticketList">
          {data.tickets.map((ticket) => (
            <div className="ticketItem" key={ticket.rewardText}>
              <TicketIcon />
              <div className="ticketText">
                <strong>{ticket.rewardText}</strong>
                <span>{ticket.count}まい</span>
              </div>
              <button onClick={() => onUse(ticket.rewardText)}>つかう</button>
            </div>
          ))}
        </div>
      )}
      {data.tickets.length > 0 && <SmallButton label="はじめにもどる" onClick={onHome} />}
    </Page>
  );
}

function GachaScreen({
  rainbowShards,
  specialSummary,
  errorMessage,
  onDraw,
  onBack,
}: {
  rainbowShards: number;
  specialSummary: SpecialCollectionSummary;
  errorMessage?: string | null;
  onDraw: () => void;
  onBack: () => void;
}) {
  const required = 10;
  const canDraw = rainbowShards >= required;
  const remaining = Math.max(0, required - rainbowShards);

  return (
    <Page title="ガチャ" className="gachaPage">
      <button className="smallButton gachaBackButton" onClick={onBack}>
        もどる
      </button>
      <section className="gachaSpecialCard" aria-label="にじのかけらガチャ">
        <div className="rainbowOrb" aria-hidden="true">
          ✦
        </div>
        <div className="gachaSpecialText">
          <h2>とくべつガチャ</h2>
          <strong className="rainbowCount">
            にじのかけら {canDraw ? `${rainbowShards}こ` : `${rainbowShards} / ${required}`}
          </strong>
          <div className="gachaSpecialStats" aria-label="スペシャルモンスターのあつめた数">
            <span>にじのアメ {specialSummary.rainbowCandy}こ</span>
            <span>スペシャルモンスター {specialSummary.ownedSpecialCount} / {specialSummary.totalSpecialCount}</span>
          </div>
          {canDraw ? (
            <p>スペシャルモンスターに あえるよ！</p>
          ) : (
            <p>あと{remaining}こで あえるよ</p>
          )}
        </div>
        <div className="gachaSpecialAction">
          <button className="gachaDrawButton" disabled={!canDraw} onClick={onDraw}>
            {canDraw ? "あいにいく！" : "まだだよ"}
          </button>
        </div>
        {errorMessage && <p className="gachaComingSoon">{errorMessage}</p>}
      </section>
      <section className="gachaOtherSection" aria-label="そのほかのガチャ">
        <h2>そのほかのガチャ</h2>
        <div className="gachaCardGrid">
          <article className="gachaMiniCard disabled">
            <strong>これから ふえるよ</strong>
            <span>じゅんびちゅう</span>
          </article>
        </div>
      </section>
    </Page>
  );
}

function SpecialGachaRevealScreen({ onDone }: { onDone: () => void }) {
  const soundSettings = useContext(SoundSettingsContext);
  const [canTap, setCanTap] = useState(false);
  const [isRevealing, setIsRevealing] = useState(false);
  const revealTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setCanTap(true), 3600);
    return () => {
      window.clearTimeout(timer);
      if (revealTimerRef.current !== null) {
        window.clearTimeout(revealTimerRef.current);
      }
    };
  }, []);

  function revealResult() {
    if (!canTap || isRevealing) return;
    playSe("gacha", soundSettings);
    setIsRevealing(true);
    revealTimerRef.current = window.setTimeout(onDone, 1500);
  }

  return (
    <Page
      title="とくべつガチャ"
      className={`specialGachaRevealPage ${canTap ? "readyToTap" : ""} ${isRevealing ? "isRevealing" : ""}`}
      ariaLive="polite"
      onClick={revealResult}
    >
      <div className="specialRevealDim" aria-hidden="true" />
      <div className="specialRevealStage" aria-hidden="true">
        <span className="specialSparkle sparkleOne">キラッ！</span>
        <span className="specialSparkle sparkleTwo">✦</span>
        <span className="specialSparkle sparkleThree">✧</span>
        <span className="specialSparkle sparkleFour">✦</span>
        <span className="specialSparkle sparkleFive">✧</span>
        <span className="specialSparkle sparkleSix">✦</span>
        <span className="specialSparkle sparkleSeven">✧</span>
        <span className="specialParticle particleOne" />
        <span className="specialParticle particleTwo" />
        <span className="specialParticle particleThree" />
        <span className="specialParticle particleFour" />
        <span className="specialParticle particleFive" />
        <span className="specialParticle particleSix" />
        <div className="specialRainbowGlow" />
        <div className="specialTapBloom" />
        <div className="specialMysteryCard">
          <span>？</span>
        </div>
      </div>
      <p className="specialRevealText">
        <span className="specialRevealWait">だれが くるかな？</span>
        <span className="specialRevealTap">タップ！</span>
      </p>
      <p className="specialTapHint">カードを タップしてね</p>
      <div className={`specialRevealFlash ${isRevealing ? "active" : ""}`} aria-hidden="true" />
    </Page>
  );
}

function SpecialGachaResultScreen({
  result,
  rainbowShards,
  rainbowCandy,
  onAgain,
  onBack,
  onHome,
}: {
  result: SpecialGachaResultState;
  rainbowShards: number;
  rainbowCandy: number;
  onAgain: () => void;
  onBack: () => void;
  onHome: () => void;
}) {
  const canDrawAgain = rainbowShards >= 10;
  const specialLabel = getSpecialPokemonLabel(result.pokemon);

  return (
    <Page title={`${result.pokemon.nameJa}が あらわれた！`} className={`rewardPage gachaResultPage ${result.isFirstCatch ? "firstCatch" : "repeatCatch"}`}>
      <div className="pokemonPrize sparkleCard specialPokemonResult">
        {specialLabel && <span className="specialDetailBadge">{specialLabel}</span>}
        <PokemonVisual pokemon={result.pokemon} className="pokemonSymbol" />
        <h2>{result.isFirstCatch ? "スペシャルモンスターを ゲット！" : "また あえたね！"}</h2>
        <strong className="gachaResultName">{result.pokemon.nameJa}</strong>
      </div>
      <p className="lead">
        {result.isFirstCatch ? (
          <>
            {result.pokemon.nameJa}が モンスターずかんに とうろくされたよ！
          </>
        ) : (
          <>
            にじのアメを ゲット！<br />
            にじのアメ +{result.rainbowCandyEarned}<br />
            <small>いま {rainbowCandy}こ</small>
          </>
        )}
      </p>
      <p className="candyLine">
        にじのかけら
        <span>いま {rainbowShards}こ</span>
      </p>
      {!canDrawAgain && <p className="gachaAgainHint">にじのかけらが たりないよ</p>}
      <div className="buttonRow rewardBottomActions">
        <BigButton label="もういちど" onClick={onAgain} disabled={!canDrawAgain} className="gachaAgainButton" sound="confirm" />
        <BigButton label="ガチャにもどる" onClick={onBack} variant="quiet" />
        <BigButton label="ホームへ" onClick={onHome} variant="quiet" />
      </div>
    </Page>
  );
}

function TicketConfirmScreen({ rewardText, onCancel, onUse }: { rewardText: string; onCancel: () => void; onUse: () => void }) {
  return (
    <Page title="このチケットを つかう？" className="ticketConfirmPage">
      <div className="ticketConfirmCard">
        <TicketIcon />
        <p className="lead">{rewardText}</p>
        <p>おうちのひとに みせてね</p>
      </div>
      <div className="ticketConfirmActions">
        <BigButton label="やめる" onClick={onCancel} variant="quiet" />
        <BigButton label="つかう" onClick={onUse} className="useTicketButton" sound="confirm" />
      </div>
    </Page>
  );
}

function TicketIcon() {
  return (
    <div className="ticketIcon" aria-hidden="true">
      <span>★</span>
    </div>
  );
}

function ParentPassScreen({ value, onChange, onSubmit, onBack }: { value: string; onChange: (value: string) => void; onSubmit: () => void; onBack: () => void }) {
  return (
    <Page title="おうちのひとへ">
      <div className="parentPanel">
        <label>
          パスワード
          <input value={value} maxLength={4} inputMode="numeric" type="password" onChange={(event) => onChange(event.target.value.replace(/\D/g, ""))} />
        </label>
        <div className="buttonRow">
          <BigButton label="入る" onClick={onSubmit} />
          <BigButton label="もどる" onClick={onBack} variant="quiet" />
        </div>
      </div>
    </Page>
  );
}

function ParentHomeScreen({
  data,
  onReward,
  onExam,
  onPassword,
  onDataReset,
  onHome,
}: {
  data: GameData;
  onReward: () => void;
  onExam: () => void;
  onPassword: () => void;
  onDataReset: () => void;
  onHome: () => void;
}) {
  return (
    <Page title="保護者設定">
      <div className="parentPanel">
        <p>今日のチケット：{data.dailyState.ticketIssuedToday ? "発行済み" : "未発行"}</p>
        <p>今日の本番：{data.dailyState.examLockedForToday ? "おしまい" : "まだできます"}</p>
        <p>現在のレベル：Lv.{data.learningProgress.makeTargetNumber.currentLevel}</p>
        <p>レベルアップまであと{getRemainingClearsToLevelUp(data)}回</p>
        <div className="buttonRow">
          <BigButton label="ごほうび設定" onClick={onReward} />
          <BigButton label="本番モード設定" onClick={onExam} />
          <BigButton label="パスワード変更" onClick={onPassword} />
          <BigButton label="データリセット" onClick={onDataReset} variant="quiet" />
          <BigButton label="はじめにもどる" onClick={onHome} variant="quiet" />
        </div>
      </div>
    </Page>
  );
}

function DataResetScreen({ onSelect, onBack }: { onSelect: (kind: ResetKind) => void; onBack: () => void }) {
  const options: ResetKind[] = ["daily", "learning", "collection", "all"];
  return (
    <Page title="データリセット">
      <div className="parentPanel resetPanel">
        <p className="lead">リセットする範囲を選んでください。</p>
        <p>すべての操作は、次の画面で確認してから実行されます。</p>
        <div className="resetOptionList">
          {options.map((kind) => (
            <button key={kind} className={kind === "all" ? "resetOption danger" : "resetOption"} onClick={() => onSelect(kind)}>
              <strong>{resetOptionText[kind].title}</strong>
              <span>{resetOptionText[kind].description}</span>
            </button>
          ))}
        </div>
        <div className="buttonRow">
          <BigButton label="もどる" onClick={onBack} variant="quiet" />
        </div>
      </div>
    </Page>
  );
}

function DataResetConfirmScreen({
  resetKind,
  onCancel,
  onConfirm,
}: {
  resetKind: ResetKind;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const resetText = resetOptionText[resetKind];
  return (
    <Page title="ほんとうに リセットしますか？">
      <div className="parentPanel resetConfirmPanel">
        <p className="lead">{resetText.title}</p>
        <p>{resetText.description}</p>
        <p className="resetWarning">この操作は もとに もどせません。</p>
        <div className="buttonRow">
          <BigButton label="やめる" onClick={onCancel} variant="quiet" />
          <BigButton label="リセットする" onClick={onConfirm} className="dangerButton" />
        </div>
      </div>
    </Page>
  );
}

function RewardSettingsScreen({ data, onSave, onBack }: { data: GameData; onSave: (rewardText: string, selectedRewardPreset: string) => void; onBack: () => void }) {
  const [rewardText, setRewardText] = useState(data.parentSettings.rewardText);
  return (
    <Page title="ごほうび設定">
      <div className="parentPanel">
        <p>現在のごほうび：{data.parentSettings.rewardText}</p>
        <label>
          新しいごほうび：
          <input value={rewardText} onChange={(event) => setRewardText(event.target.value)} />
        </label>
        <div className="presetRow">
          {rewardPresets.map((preset) => (
            <button key={preset} onClick={() => setRewardText(preset)}>{preset}</button>
          ))}
        </div>
        <div className="buttonRow">
          <BigButton label="保存する" onClick={() => onSave(rewardText.trim() || "アイス1こ", rewardText)} />
          <BigButton label="もどる" onClick={onBack} variant="quiet" />
        </div>
      </div>
    </Page>
  );
}

function ExamSettingsScreen({ data, onSave, onBack }: { data: GameData; onSave: (seconds: number) => void; onBack: () => void }) {
  const [seconds, setSeconds] = useState(data.parentSettings.examSecondsPerQuestion);
  return (
    <Page title="本番モード設定">
      <div className="parentPanel">
        <label>
          本番モードの制限時間
          <span className="inlineInput">
            1問あたり
            <input
              value={seconds}
              type="number"
              min={3}
              max={60}
              onChange={(event) => setSeconds(Number(event.target.value))}
            />
            秒
          </span>
        </label>
        <p>レベルアップ条件</p>
        <p>Lv.1〜5：本番全問正解1回でレベルアップ</p>
        <p>Lv.6〜15：本番全問正解2回でレベルアップ</p>
        <p>Lv.16〜20：本番全問正解3回でレベルアップ</p>
        <div className="buttonRow">
          <BigButton label="保存する" onClick={() => onSave(normalizeExamSecondsPerQuestion(seconds))} />
          <BigButton label="もどる" onClick={onBack} variant="quiet" />
        </div>
      </div>
    </Page>
  );
}

function PasswordSettingsScreen({ onSave, onBack }: { onSave: (passcode: string) => void; onBack: () => void }) {
  const [passcode, setPasscode] = useState("");
  return (
    <Page title="パスワード変更">
      <div className="parentPanel">
        <label>
          新しい4桁パスワード
          <input value={passcode} maxLength={4} inputMode="numeric" onChange={(event) => setPasscode(event.target.value.replace(/\D/g, ""))} />
        </label>
        <div className="buttonRow">
          <BigButton label="保存する" onClick={() => /^\d{4}$/.test(passcode) && onSave(passcode)} />
          <BigButton label="もどる" onClick={onBack} variant="quiet" />
        </div>
      </div>
    </Page>
  );
}

function LevelGauge({ data, courseId = "make-number" }: { data: GameData; courseId?: LearningCourseId }) {
  const progress = data.courseProgress[courseId];
  const level = progress.level;
  const current = progress.perfectClearsTowardNextLevel;
  const required = Math.max(1, getRemainingClearsToLevelUp(data, courseId) + current);
  return (
    <div className="levelGauge" aria-label={`Lv.${level}`}>
      {Array.from({ length: required }, (_, index) => (
        <span key={index} className={index < current ? "filled" : ""} />
      ))}
    </div>
  );
}

export default App;
