import { MOCK_POKEMON, getPokemonById } from "../data/pokemon";
import { COURSE_ORDER, COURSE_UNLOCK_REQUIREMENTS } from "./courses";
import type {
  CourseProgress,
  GameData,
  LearningCourseId,
  PausedPracticeSession,
  PlayStage,
  PokemonCard,
  PokemonData,
  PokemonType,
} from "../types";
import { getTodayKey } from "./date";

const STORAGE_KEY = "sansuu-monsters-game-data";
const CURRENT_VERSION = 1;

const EMPTY_CANDIES: Record<PokemonType, number> = {
  normal: 0,
  fire: 0,
  water: 0,
  grass: 0,
  light: 0,
  special: 0,
  electric: 0,
  ice: 0,
  fighting: 0,
  poison: 0,
  ground: 0,
  flying: 0,
  psychic: 0,
  bug: 0,
  rock: 0,
  ghost: 0,
  dragon: 0,
  dark: 0,
  steel: 0,
  fairy: 0,
};

function clampCourseLevel(value: unknown): number {
  const numericValue = typeof value === "number" && Number.isFinite(value) ? value : 1;
  return Math.max(1, Math.min(20, Math.round(numericValue)));
}

function normalizeNonNegativeCount(value: unknown): number {
  const numericValue = typeof value === "number" && Number.isFinite(value) ? value : 0;
  return Math.max(0, Math.round(numericValue));
}

function getInitialCourseProgress(): Record<LearningCourseId, CourseProgress> {
  return COURSE_ORDER.reduce(
    (progress, courseId) => ({
      ...progress,
      [courseId]: {
        level: 1,
        maxLevel: 20,
        perfectClearsTowardNextLevel: 0,
        unlocked: isPublicPortfolioInitialCourse(courseId),
        mastered: false,
      },
    }),
    {} as Record<LearningCourseId, CourseProgress>,
  );
}

function isPublicPortfolioInitialCourse(courseId: LearningCourseId): boolean {
  return (
    courseId === "make-number" ||
    courseId === "addition-beginner" ||
    courseId === "addition-normal" ||
    courseId === "subtraction-intermediate"
  );
}

function normalizeCourseProgress(
  rawCourseProgress: Partial<Record<LearningCourseId, Partial<CourseProgress>>> | undefined,
  legacyProgress: GameData["learningProgress"]["makeTargetNumber"],
): Record<LearningCourseId, CourseProgress> {
  const initial = getInitialCourseProgress();
  const courseProgress = COURSE_ORDER.reduce((progress, courseId) => {
    const legacyRawCourseProgress = rawCourseProgress as
      | (Partial<Record<LearningCourseId | "addition-intermediate", Partial<CourseProgress>>>)
      | undefined;
    const rawCourse =
      courseId === "addition-normal"
        ? legacyRawCourseProgress?.["addition-normal"] ?? legacyRawCourseProgress?.["addition-intermediate"]
        : legacyRawCourseProgress?.[courseId];
    const rawLevel = courseId === "make-number" ? rawCourse?.level ?? legacyProgress.currentLevel : rawCourse?.level;
    const masteredFromStoredData = Boolean(rawCourse?.mastered) || (courseId === "make-number" && legacyProgress.isMastered);
    const level = masteredFromStoredData ? 20 : clampCourseLevel(rawLevel);
    const mastered = masteredFromStoredData || level >= 20;
    return {
      ...progress,
      [courseId]: {
        ...initial[courseId],
        ...rawCourse,
        level,
        maxLevel: 20,
        perfectClearsTowardNextLevel:
          courseId === "make-number"
            ? Math.max(0, rawCourse?.perfectClearsTowardNextLevel ?? legacyProgress.perfectClearsTowardNextLevel)
            : Math.max(0, rawCourse?.perfectClearsTowardNextLevel ?? 0),
        unlocked: isPublicPortfolioInitialCourse(courseId) || Boolean(rawCourse?.unlocked),
        mastered,
      },
    };
  }, initial);

  return applyCourseUnlocks(courseProgress);
}

function normalizePokemonCards(rawCards: Partial<Record<string, Partial<PokemonCard>>> | undefined): Record<string, PokemonCard> {
  if (!rawCards) return {};

  return Object.entries(rawCards).reduce((cards, [key, rawCard]) => {
    const pokemonId = typeof rawCard?.pokemonId === "number" ? rawCard.pokemonId : Number(key);
    const pokemon = getPokemonById(pokemonId);
    if (!pokemon) return cards;
    const shinyLevel =
      typeof rawCard?.shinyLevel === "number" && Number.isFinite(rawCard.shinyLevel)
        ? Math.max(0, Math.min(5, Math.round(rawCard.shinyLevel)))
        : 0;

    return {
      ...cards,
      [String(pokemon.id)]: {
        pokemonId: pokemon.id,
        nameJa: pokemon.nameJa,
        owned: Boolean(rawCard?.owned),
        primaryType: pokemon.primaryType,
        shinyLevel,
        obtainedCount: Math.max(0, Math.round(rawCard?.obtainedCount ?? (rawCard?.owned ? 1 : 0))),
        lastObtainedAt: rawCard?.lastObtainedAt,
      },
    };
  }, {} as Record<string, PokemonCard>);
}

function normalizePausedPracticeSessions(
  rawSessions: Partial<Record<string, Partial<PausedPracticeSession>>> | undefined,
): Record<string, PausedPracticeSession> {
  if (!rawSessions) return {};

  return Object.entries(rawSessions).reduce((sessions, [key, rawSession]) => {
    const courseId = rawSession?.courseId;
    const stage = rawSession?.stage;
    const problems = rawSession?.problems;
    const answers = rawSession?.answers;
    if (!courseId || !COURSE_ORDER.includes(courseId)) return sessions;
    if (!isPlayStage(stage)) return sessions;
    if (!Array.isArray(problems) || problems.length === 0) return sessions;
    if (!Array.isArray(answers)) return sessions;

    const normalizedAnswers = answers.slice(0, problems.length).map(Boolean);
    if (normalizedAnswers.length >= problems.length) return sessions;

    return {
      ...sessions,
      [key]: {
        courseId,
        mode: "practice",
        stage,
        problems,
        answers: normalizedAnswers,
        savedAt: typeof rawSession.savedAt === "string" ? rawSession.savedAt : new Date().toISOString(),
      },
    };
  }, {} as Record<string, PausedPracticeSession>);
}

function isPlayStage(value: unknown): value is PlayStage {
  return (
    value === "target5to7" ||
    value === "target8to10" ||
    value === "target5to10" ||
    value === "additionBeginner" ||
    value === "additionNormal" ||
    value === "subtractionBeginner" ||
    value === "subtractionNormal"
  );
}

function applyCourseUnlocks(
  progress: Record<LearningCourseId, CourseProgress>,
): Record<LearningCourseId, CourseProgress> {
  let nextProgress = {
    ...progress,
    "make-number": {
      ...progress["make-number"],
      unlocked: true,
      mastered: progress["make-number"].mastered || progress["make-number"].level >= 20,
    },
  };

  for (const courseId of COURSE_ORDER) {
    const requiredCourseId = COURSE_UNLOCK_REQUIREMENTS[courseId];
    if (!requiredCourseId) continue;
    const requiredCourse = nextProgress[requiredCourseId];
    if (requiredCourse?.mastered || requiredCourse?.level >= 20) {
      nextProgress = {
        ...nextProgress,
        [courseId]: {
          ...nextProgress[courseId],
          unlocked: true,
        },
      };
    }
  }

  return COURSE_ORDER.reduce(
    (normalized, courseId) => ({
      ...normalized,
      [courseId]: {
        ...nextProgress[courseId],
        mastered: nextProgress[courseId].mastered || nextProgress[courseId].level >= 20,
      },
    }),
    {} as Record<LearningCourseId, CourseProgress>,
  );
}

export function getInitialGameData(): GameData {
  const today = getTodayKey();

  return {
    version: CURRENT_VERSION,
    hasCompletedInitialSetup: false,
    parentSettings: {
      passcode: "",
      rewardText: "アイス1こ",
      selectedRewardPreset: "アイス1こ",
      examSecondsPerQuestion: 15,
    },
    learningProgress: {
      makeTargetNumber: {
        currentLevel: 1,
        maxLevel: 20,
        perfectClearsTowardNextLevel: 0,
        isMastered: false,
      },
    },
    courseProgress: getInitialCourseProgress(),
    dailyState: {
      date: today,
      ticketIssuedToday: false,
      leveledUpToday: false,
      examLockedForToday: false,
    },
    tickets: [],
    rainbowShards: 0,
    rainbowCandy: 0,
    candiesByType: { ...EMPTY_CANDIES },
    pokemonCards: {},
    recentPokemonIds: [],
    pausedPracticeSessions: {},
    soundSettings: {
      seEnabled: true,
      bgmEnabled: false,
    },
    lastSeenNoticeVersion: undefined,
  };
}

function resetDailyStateIfNeeded(data: GameData): GameData {
  const today = getTodayKey();
  if (data.dailyState.date === today) {
    return data;
  }

  return {
    ...data,
    dailyState: {
      date: today,
      ticketIssuedToday: false,
      leveledUpToday: false,
      examLockedForToday: false,
    },
  };
}

function migrateGameData(raw: Partial<GameData>): GameData {
  const initial = getInitialGameData();
  const rawParentSettings = raw.parentSettings as Partial<GameData["parentSettings"]> | undefined;
  const rawLevel = raw.learningProgress?.makeTargetNumber?.currentLevel;
  const currentLevel =
    typeof rawLevel === "number" && Number.isFinite(rawLevel) ? Math.max(1, Math.min(20, rawLevel)) : 1;
  const migratedSeconds = normalizeExamSecondsPerQuestion(rawParentSettings?.examSecondsPerQuestion);
  const legacyProgress = {
    ...initial.learningProgress.makeTargetNumber,
    ...raw.learningProgress?.makeTargetNumber,
    currentLevel,
    isMastered: Boolean(raw.learningProgress?.makeTargetNumber?.isMastered) || currentLevel >= 20,
  };
  const courseProgress = normalizeCourseProgress(
    raw.courseProgress as Partial<Record<LearningCourseId, Partial<CourseProgress>>> | undefined,
    legacyProgress,
  );
  const makeNumberProgress = courseProgress["make-number"];
  const merged: GameData = {
    ...initial,
    ...raw,
    parentSettings: {
      passcode: rawParentSettings?.passcode ?? initial.parentSettings.passcode,
      rewardText: rawParentSettings?.rewardText ?? initial.parentSettings.rewardText,
      selectedRewardPreset: rawParentSettings?.selectedRewardPreset ?? initial.parentSettings.selectedRewardPreset,
      examSecondsPerQuestion: migratedSeconds,
    },
    learningProgress: {
      makeTargetNumber: {
        currentLevel: makeNumberProgress.level,
        maxLevel: makeNumberProgress.maxLevel,
        perfectClearsTowardNextLevel: makeNumberProgress.perfectClearsTowardNextLevel,
        isMastered: makeNumberProgress.mastered,
      },
    },
    courseProgress,
    dailyState: {
      ...initial.dailyState,
      ...raw.dailyState,
    },
    candiesByType: {
      ...initial.candiesByType,
      ...raw.candiesByType,
    },
    tickets: raw.tickets ?? initial.tickets,
    rainbowShards: normalizeNonNegativeCount(raw.rainbowShards),
    rainbowCandy: normalizeNonNegativeCount(raw.rainbowCandy),
    pokemonCards: normalizePokemonCards(raw.pokemonCards),
    recentPokemonIds: (raw.recentPokemonIds ?? initial.recentPokemonIds).filter((id) => Boolean(getPokemonById(id))).slice(0, 6),
    pausedPracticeSessions: normalizePausedPracticeSessions(raw.pausedPracticeSessions),
    soundSettings: {
      seEnabled: raw.soundSettings?.seEnabled ?? initial.soundSettings.seEnabled,
      bgmEnabled: raw.soundSettings?.bgmEnabled ?? initial.soundSettings.bgmEnabled,
    },
    lastSeenNoticeVersion:
      typeof raw.lastSeenNoticeVersion === "string" ? raw.lastSeenNoticeVersion : initial.lastSeenNoticeVersion,
    version: CURRENT_VERSION,
  };

  const normalized = resetDailyStateIfNeeded(merged);
  if (!isInitialSetupComplete(normalized)) {
    return {
      ...initial,
      parentSettings: {
        ...initial.parentSettings,
        rewardText: normalized.parentSettings.rewardText || initial.parentSettings.rewardText,
        selectedRewardPreset: normalized.parentSettings.selectedRewardPreset || initial.parentSettings.selectedRewardPreset,
        examSecondsPerQuestion: normalized.parentSettings.examSecondsPerQuestion,
      },
      hasCompletedInitialSetup: false,
      soundSettings: normalized.soundSettings,
      lastSeenNoticeVersion: normalized.lastSeenNoticeVersion,
    };
  }

  return normalized;
}

export function isInitialSetupComplete(data: GameData): boolean {
  return (
    data.hasCompletedInitialSetup === true &&
    /^\d{4}$/.test(data.parentSettings.passcode ?? "") &&
    (data.parentSettings.rewardText ?? "").trim().length > 0 &&
    Number.isFinite(data.parentSettings.examSecondsPerQuestion)
  );
}

export function normalizeExamSecondsPerQuestion(value: unknown): number {
  const numericValue = typeof value === "number" && Number.isFinite(value) ? value : 15;
  return Math.max(3, Math.min(60, Math.round(numericValue)));
}

export function resetDailyExamState(data: GameData): GameData {
  return {
    ...data,
    dailyState: {
      date: getTodayKey(),
      ticketIssuedToday: false,
      leveledUpToday: false,
      examLockedForToday: false,
    },
  };
}

export function resetLearningProgress(data: GameData): GameData {
  const courseProgress = getInitialCourseProgress();
  const makeNumberProgress = courseProgress["make-number"];
  return {
    ...data,
    learningProgress: {
      makeTargetNumber: {
        currentLevel: makeNumberProgress.level,
        maxLevel: makeNumberProgress.maxLevel,
        perfectClearsTowardNextLevel: makeNumberProgress.perfectClearsTowardNextLevel,
        isMastered: makeNumberProgress.mastered,
      },
    },
    courseProgress,
    pausedPracticeSessions: {},
  };
}

export function resetCollectionData(data: GameData): GameData {
  return {
    ...data,
    tickets: [],
    candiesByType: { ...EMPTY_CANDIES },
    pokemonCards: {},
    recentPokemonIds: [],
  };
}

export function resetAllGameData(): GameData {
  return getInitialGameData();
}

export function loadGameData(): GameData {
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (!stored) {
    return getInitialGameData();
  }

  try {
    return migrateGameData(JSON.parse(stored) as Partial<GameData>);
  } catch {
    return getInitialGameData();
  }
}

export function saveGameData(data: GameData): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

export function getPerfectClearsRequired(level: number): number {
  if (level <= 5) return 1;
  if (level <= 15) return 2;
  return 3;
}

export function getRemainingClearsToLevelUp(data: GameData, courseId: LearningCourseId = "make-number"): number {
  const progress = data.courseProgress[courseId];
  if (progress.mastered) return 0;
  return Math.max(0, getPerfectClearsRequired(progress.level) - progress.perfectClearsTowardNextLevel);
}

export function addRewardTicket(data: GameData): GameData {
  const rewardText = data.parentSettings.rewardText || "アイス1こ";
  const existing = data.tickets.find((ticket) => ticket.rewardText === rewardText);
  const tickets = existing
    ? data.tickets.map((ticket) =>
        ticket.rewardText === rewardText ? { ...ticket, count: ticket.count + 1 } : ticket,
      )
    : [...data.tickets, { rewardText, count: 1 }];

  return {
    ...data,
    tickets,
    dailyState: {
      ...data.dailyState,
      ticketIssuedToday: true,
      leveledUpToday: true,
      examLockedForToday: true,
    },
  };
}

export function applyPerfectExamClear(data: GameData, courseId: LearningCourseId = "make-number"): {
  data: GameData;
  leveledUp: boolean;
  ticketIssued: boolean;
  reachedMaster: boolean;
  unlockedCourseIds: LearningCourseId[];
} {
  const progress = data.courseProgress[courseId];
  if (progress.mastered || progress.level >= progress.maxLevel) {
    return { data, leveledUp: false, ticketIssued: false, reachedMaster: true, unlockedCourseIds: [] };
  }

  const nextCount = progress.perfectClearsTowardNextLevel + 1;
  const required = getPerfectClearsRequired(progress.level);
  if (nextCount < required) {
    const nextCourseProgress = {
      ...data.courseProgress,
      [courseId]: {
        ...progress,
        perfectClearsTowardNextLevel: nextCount,
      },
    };
    const makeNumberProgress = nextCourseProgress["make-number"];
    return {
      data: {
        ...data,
        learningProgress: {
          makeTargetNumber: {
            currentLevel: makeNumberProgress.level,
            maxLevel: makeNumberProgress.maxLevel,
            perfectClearsTowardNextLevel: makeNumberProgress.perfectClearsTowardNextLevel,
            isMastered: makeNumberProgress.mastered,
          },
        },
        courseProgress: nextCourseProgress,
      },
      leveledUp: false,
      ticketIssued: false,
      reachedMaster: false,
      unlockedCourseIds: [],
    };
  }

  const nextLevel = Math.min(progress.level + 1, progress.maxLevel);
  const reachedMaster = nextLevel >= progress.maxLevel;
  const nextCourseProgress = applyCourseUnlocks({
    ...data.courseProgress,
    [courseId]: {
      ...progress,
      level: nextLevel,
      perfectClearsTowardNextLevel: 0,
      mastered: reachedMaster,
    },
  });
  const unlockedCourseIds = COURSE_ORDER.filter(
    (courseId) => !data.courseProgress[courseId]?.unlocked && nextCourseProgress[courseId]?.unlocked,
  );
  const leveledData: GameData = {
    ...data,
    learningProgress: {
      makeTargetNumber: {
        currentLevel: nextCourseProgress["make-number"].level,
        maxLevel: nextCourseProgress["make-number"].maxLevel,
        perfectClearsTowardNextLevel: nextCourseProgress["make-number"].perfectClearsTowardNextLevel,
        isMastered: nextCourseProgress["make-number"].mastered,
      },
    },
    courseProgress: nextCourseProgress,
  };

  return {
    data: addRewardTicket(leveledData),
    leveledUp: true,
    ticketIssued: true,
    reachedMaster,
    unlockedCourseIds,
  };
}

export function getCandyAmount(mode: "practice" | "exam", correctCount: number): number {
  if (mode === "practice") return 1;
  if (correctCount >= 5) return 3;
  if (correctCount >= 3) return 2;
  return 1;
}

export function addPokemonReward(
  data: GameData,
  pokemon: PokemonData,
  candyAmount: number,
): { data: GameData; isFirstCatch: boolean } {
  const key = String(pokemon.id);
  const previous = data.pokemonCards[key];
  const isFirstCatch = !previous?.owned;
  const now = new Date().toISOString();

  const nextCards = {
    ...data.pokemonCards,
    [key]: {
      pokemonId: pokemon.id,
      nameJa: pokemon.nameJa,
      owned: true,
      primaryType: pokemon.primaryType,
      shinyLevel: previous?.shinyLevel ?? 0,
      obtainedCount: (previous?.obtainedCount ?? 0) + 1,
      lastObtainedAt: now,
    },
  };

  const recentPokemonIds = [pokemon.id, ...data.recentPokemonIds.filter((id) => id !== pokemon.id)].slice(0, 6);

  return {
    data: {
      ...data,
      candiesByType: {
        ...data.candiesByType,
        [pokemon.primaryType]: (data.candiesByType[pokemon.primaryType] ?? 0) + candyAmount,
      },
      pokemonCards: nextCards,
      recentPokemonIds,
    },
    isFirstCatch,
  };
}

export function addSpecialPokemonReward(
  data: GameData,
  pokemon: PokemonData,
  rainbowCandyAmount = 1,
): { data: GameData; isFirstCatch: boolean; rainbowCandyEarned: number } {
  const key = String(pokemon.id);
  const previous = data.pokemonCards[key];
  const isFirstCatch = !previous?.owned;
  const now = new Date().toISOString();

  const nextCards = {
    ...data.pokemonCards,
    [key]: {
      pokemonId: pokemon.id,
      nameJa: pokemon.nameJa,
      owned: true,
      primaryType: pokemon.primaryType,
      shinyLevel: previous?.shinyLevel ?? 0,
      obtainedCount: (previous?.obtainedCount ?? 0) + 1,
      lastObtainedAt: now,
    },
  };

  const recentPokemonIds = [pokemon.id, ...data.recentPokemonIds.filter((id) => id !== pokemon.id)].slice(0, 6);
  const rainbowCandyEarned = isFirstCatch ? 0 : Math.max(0, Math.round(rainbowCandyAmount));

  return {
    data: {
      ...data,
      rainbowCandy: data.rainbowCandy + rainbowCandyEarned,
      pokemonCards: nextCards,
      recentPokemonIds,
    },
    isFirstCatch,
    rainbowCandyEarned,
  };
}

function spendCandy(data: GameData, type: PokemonType, amount: number): GameData {
  return {
    ...data,
    candiesByType: {
      ...data.candiesByType,
      [type]: Math.max(0, (data.candiesByType[type] ?? 0) - amount),
    },
  };
}

function spendRainbowCandy(data: GameData, amount: number): GameData {
  return {
    ...data,
    rainbowCandy: Math.max(0, data.rainbowCandy - amount),
  };
}

function usesRainbowCandyForCardLevel(pokemon: PokemonData): boolean {
  return Boolean(pokemon.isLegendary || pokemon.isMythical);
}

function registerOwnedPokemon(data: GameData, pokemon: PokemonData): GameData {
  const key = String(pokemon.id);
  const previous = data.pokemonCards[key];
  const now = new Date().toISOString();

  return {
    ...data,
    pokemonCards: {
      ...data.pokemonCards,
      [key]: {
        pokemonId: pokemon.id,
        nameJa: pokemon.nameJa,
        owned: true,
        primaryType: pokemon.primaryType,
        shinyLevel: previous?.shinyLevel ?? 0,
        obtainedCount: Math.max(1, (previous?.obtainedCount ?? 0) + 1),
        lastObtainedAt: now,
      },
    },
    recentPokemonIds: [pokemon.id, ...data.recentPokemonIds.filter((id) => id !== pokemon.id)].slice(0, 6),
  };
}

export function evolvePokemonCard(
  data: GameData,
  fromPokemon: PokemonData,
  toPokemon: PokemonData,
  candyCost: number,
  candyType: PokemonType = fromPokemon.primaryType,
): GameData {
  return registerOwnedPokemon(spendCandy(data, candyType, candyCost), toPokemon);
}

export function upgradePokemonCardLevel(data: GameData, pokemon: PokemonData, candyCost: number): GameData {
  const key = String(pokemon.id);
  const previous = data.pokemonCards[key];
  if (!previous?.owned) return data;
  const spentData = usesRainbowCandyForCardLevel(pokemon)
    ? spendRainbowCandy(data, candyCost)
    : spendCandy(data, pokemon.primaryType, candyCost);

  return {
    ...spentData,
    pokemonCards: {
      ...spentData.pokemonCards,
      [key]: {
        ...previous,
        shinyLevel: Math.min(5, (previous.shinyLevel ?? 0) + 1),
      },
    },
  };
}

export function getAllPokemonCards(data: GameData) {
  return MOCK_POKEMON.map((pokemon) => ({
    pokemon,
    card: data.pokemonCards[String(pokemon.id)],
  }));
}
