export type PokemonType =
  | "normal"
  | "fire"
  | "water"
  | "grass"
  | "light"
  | "special"
  | "electric"
  | "ice"
  | "fighting"
  | "poison"
  | "ground"
  | "flying"
  | "psychic"
  | "bug"
  | "rock"
  | "ghost"
  | "dragon"
  | "dark"
  | "steel"
  | "fairy";

export type PokemonRegionId =
  | "kanto"
  | "johto"
  | "hoenn"
  | "sinnoh"
  | "unova"
  | "kalos"
  | "alola"
  | "galar"
  | "paldea";

export type PokemonRegion = {
  id: PokemonRegionId;
  nameJa: string;
  totalCount: number;
};

export type PokemonGrowthOptionType = "evolution" | "form" | "mega" | "gigantamax";

export type PokemonUnlockRequirement = {
  requiredCandyType?: PokemonType;
  requiredCandy: number;
};

export type PokemonEvolution = PokemonUnlockRequirement & {
  toPokemonId: number;
  label?: string;
};

export type PokemonFormUnlock = PokemonUnlockRequirement & {
  toPokemonId: number;
  label?: string;
};

export type PokemonSpecialFormKind = "mega" | "gigantamax";

export type PokemonSpecialForm = PokemonFormUnlock & {
  kind: PokemonSpecialFormKind;
};

export type PokemonGrowthOption = {
  type: PokemonGrowthOptionType;
  toPokemonId: number;
  candyType?: PokemonType;
  candyCost: number;
  label?: string;
  actionLabel?: string;
  selectTitle?: string;
};

export type PokemonEvolutionOption = Omit<PokemonGrowthOption, "type">;

export type PokemonData = {
  id: number;
  pokeApiId?: number;
  name?: string;
  nameJa: string;
  types?: PokemonType[];
  primaryType: PokemonType;
  generation?: number;
  region?: string;
  regionId: PokemonRegionId;
  symbol: string;
  imageUrl?: string;
  spriteUrl?: string;
  officialArtworkUrl?: string;
  descriptionJa?: string;
  isLegendary?: boolean;
  isMythical?: boolean;
  isMega?: boolean;
  isGigantamax?: boolean;
  isRegionalForm?: boolean;
  isAlternateForm?: boolean;
  isDefaultForm?: boolean;
  hasAlternateForms?: boolean;
  isBaseRewardPokemon?: boolean;
  evolutions?: PokemonEvolution[];
  regionalForms?: PokemonFormUnlock[];
  formChanges?: PokemonFormUnlock[];
  alternateForms?: PokemonFormUnlock[];
  specialForms?: PokemonSpecialForm[];
  evolvesFromId?: number;
  evolvesToId?: number;
  evolutionCandyCost?: number;
  growthOptions?: PokemonGrowthOption[];
  evolutionOptions?: PokemonEvolutionOption[];
  source?: "original" | "mock";
};

export type PokemonCard = {
  pokemonId: number;
  nameJa: string;
  owned: boolean;
  primaryType: PokemonType;
  shinyLevel: number;
  obtainedCount: number;
  lastObtainedAt?: string;
};

export type LearningCourseId =
  | "make-number"
  | "addition-beginner"
  | "addition-normal"
  | "addition-advanced"
  | "subtraction-beginner"
  | "subtraction-intermediate"
  | "subtraction-advanced";

export type CourseProgress = {
  level: number;
  maxLevel: number;
  perfectClearsTowardNextLevel: number;
  unlocked: boolean;
  mastered: boolean;
};

export type PausedPracticeSession = {
  mode: "practice";
  courseId: LearningCourseId;
  stage: PlayStage;
  problems: MathProblem[];
  answers: boolean[];
  savedAt: string;
};

export type SoundSettings = {
  seEnabled: boolean;
  bgmEnabled: boolean;
};

export type GameData = {
  version: number;
  hasCompletedInitialSetup: boolean;
  parentSettings: {
    passcode: string;
    rewardText: string;
    selectedRewardPreset: string;
    examSecondsPerQuestion: number;
  };
  learningProgress: {
    makeTargetNumber: {
      currentLevel: number;
      maxLevel: number;
      perfectClearsTowardNextLevel: number;
      isMastered: boolean;
    };
  };
  courseProgress: Record<LearningCourseId, CourseProgress>;
  dailyState: {
    date: string;
    ticketIssuedToday: boolean;
    leveledUpToday: boolean;
    examLockedForToday: boolean;
  };
  tickets: {
    rewardText: string;
    count: number;
  }[];
  rainbowShards: number;
  rainbowCandy: number;
  candiesByType: Record<PokemonType, number>;
  pokemonCards: Record<string, PokemonCard>;
  recentPokemonIds: number[];
  pausedPracticeSessions: Record<string, PausedPracticeSession>;
  soundSettings: SoundSettings;
  lastSeenNoticeVersion?: string;
};

export type MathProblem = {
  id: string;
  kind: "make-number" | "addition" | "subtraction";
  target: number;
  shown: number;
  addendA?: number;
  addendB?: number;
  minuend?: number;
  subtrahend?: number;
  answer: number;
};

export type PlayMode = "practice" | "exam";

export type PlayStage =
  | "target5to7"
  | "target8to10"
  | "target5to10"
  | "additionBeginner"
  | "additionNormal"
  | "subtractionBeginner"
  | "subtractionNormal";

export type SessionResult = {
  courseId: LearningCourseId;
  stage: PlayStage;
  mode: PlayMode;
  correctCount: number;
  total: number;
  wasPerfect: boolean;
  leveledUp: boolean;
  ticketIssued: boolean;
  reachedMaster: boolean;
  unlockedCourseIds: LearningCourseId[];
  activeAnswerCount: number;
  rewardEligible: boolean;
  noRewardReason?: "quitEarly" | "noActiveAnswer";
  rainbowShardsEarned: number;
};
