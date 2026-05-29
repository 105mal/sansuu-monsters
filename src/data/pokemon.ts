import type { PokemonData, PokemonRegion, PokemonRegionId, PokemonType } from "../types";

export const TYPE_LABELS: Record<PokemonType, string> = {
  normal: "ノーマル",
  fire: "ほのお",
  water: "みず",
  grass: "くさ",
  light: "ひかり",
  dark: "やみ",
  special: "スペシャル",
  electric: "でんき",
  ice: "こおり",
  fighting: "かくとう",
  poison: "どく",
  ground: "じめん",
  flying: "ひこう",
  psychic: "エスパー",
  bug: "むし",
  rock: "いわ",
  ghost: "ゴースト",
  dragon: "ドラゴン",
  steel: "はがね",
  fairy: "フェアリー",
};

export const TYPE_META: Record<PokemonType, { label: string; chipClass: string }> = {
  normal: { label: "ノーマル", chipClass: "type-normal" },
  fire: { label: "ほのお", chipClass: "type-fire" },
  water: { label: "みず", chipClass: "type-water" },
  grass: { label: "くさ", chipClass: "type-grass" },
  light: { label: "ひかり", chipClass: "type-light" },
  dark: { label: "やみ", chipClass: "type-dark" },
  special: { label: "スペシャル", chipClass: "type-special" },
  electric: { label: "でんき", chipClass: "type-electric" },
  ice: { label: "こおり", chipClass: "type-ice" },
  fighting: { label: "かくとう", chipClass: "type-fighting" },
  poison: { label: "どく", chipClass: "type-poison" },
  ground: { label: "じめん", chipClass: "type-ground" },
  flying: { label: "ひこう", chipClass: "type-flying" },
  psychic: { label: "エスパー", chipClass: "type-psychic" },
  bug: { label: "むし", chipClass: "type-bug" },
  rock: { label: "いわ", chipClass: "type-rock" },
  ghost: { label: "ゴースト", chipClass: "type-ghost" },
  dragon: { label: "ドラゴン", chipClass: "type-dragon" },
  steel: { label: "はがね", chipClass: "type-steel" },
  fairy: { label: "フェアリー", chipClass: "type-fairy" },
};

export const POKEDEX_REGIONS: PokemonRegion[] = [{ id: "kanto", nameJa: "はじまりのしま", totalCount: 18 }];

const monsterImageUrl = (id: number) => `/monsters/monster-${String(id).padStart(3, "0")}.svg`;

const monster = (
  id: number,
  nameJa: string,
  primaryType: PokemonType,
  symbol: string,
  descriptionJa: string,
  options: Partial<PokemonData> = {},
): PokemonData => ({
  id,
  name: `monster-${id}`,
  nameJa,
  primaryType,
  types: [primaryType],
  regionId: "kanto",
  symbol,
  imageUrl: monsterImageUrl(id),
  spriteUrl: monsterImageUrl(id),
  officialArtworkUrl: monsterImageUrl(id),
  descriptionJa,
  isDefaultForm: true,
  hasAlternateForms: false,
  source: "original",
  ...options,
});

export const MOCK_POKEMON: PokemonData[] = [
  monster(1, "ぽかりん", "fire", "ほ", "ぽかぽか あたたかい ほのおのこ。\nがんばるこを そばで おうえんするよ。", {
    isBaseRewardPokemon: true,
    evolutions: [{ toPokemonId: 2, requiredCandyType: "fire", requiredCandy: 3, label: "ぽかろん" }],
  }),
  monster(2, "ぽかろん", "fire", "炎", "おおきな ほのおで みんなを てらすよ。\nこころまで ぽかぽかに してくれる。", {
    evolvesFromId: 1,
    isBaseRewardPokemon: false,
  }),
  monster(3, "メラまる", "fire", "メ", "まんまるな ほのおの モンスター。\nうれしいと メラメラ ひかるよ。", {
    isBaseRewardPokemon: true,
  }),
  monster(4, "はっぱこ", "grass", "葉", "あたまの はっぱを ゆらして あいさつするよ。\nおひさまが だいすき。", {
    isBaseRewardPokemon: true,
    evolutions: [{ toPokemonId: 5, requiredCandyType: "grass", requiredCandy: 3, label: "はっぱるん" }],
  }),
  monster(5, "はっぱるん", "grass", "草", "おおきな はっぱで かぜを おこすよ。\nなかまを やさしく つつんでくれる。", {
    evolvesFromId: 4,
    isBaseRewardPokemon: false,
  }),
  monster(6, "もりっぴ", "grass", "森", "もりのなかを ぴょんぴょん はねるよ。\nきのみを みつけるのが とくい。", {
    isBaseRewardPokemon: true,
  }),
  monster(7, "しずくん", "water", "水", "みずたまりから うまれた ちいさなこ。\nしずくを あつめるのが だいすき。", {
    isBaseRewardPokemon: true,
    evolutions: [{ toPokemonId: 8, requiredCandyType: "water", requiredCandy: 3, label: "しずキング" }],
  }),
  monster(8, "しずキング", "water", "王", "きらきらした みずを あやつる モンスター。\nなみのうえを すいすい すすむよ。", {
    evolvesFromId: 7,
    isBaseRewardPokemon: false,
  }),
  monster(9, "ぷくまる", "water", "泡", "ぷくぷく あわを つくるのが すき。\nあわで みんなを わらわせるよ。", {
    isBaseRewardPokemon: true,
  }),
  monster(10, "ぴかりん", "light", "光", "ちいさな ひかりを もっている モンスター。\nくらいみちを やさしく てらすよ。", {
    isBaseRewardPokemon: true,
    evolutions: [{ toPokemonId: 11, requiredCandyType: "light", requiredCandy: 3, label: "きらろん" }],
  }),
  monster(11, "きらろん", "light", "星", "からだじゅうが キラキラ かがやくよ。\nがんばったこに ひかりを わけてくれる。", {
    evolvesFromId: 10,
    isBaseRewardPokemon: false,
  }),
  monster(12, "スタルン", "light", "☆", "ほしのかたちの ちいさな モンスター。\nねがいごとを そっと きいてくれる。", {
    isBaseRewardPokemon: true,
  }),
  monster(13, "くろもこ", "dark", "影", "よるのくもみたいな ふわふわモンスター。\nくらいところでも こわがらないよ。", {
    isBaseRewardPokemon: true,
    evolutions: [{ toPokemonId: 14, requiredCandyType: "dark", requiredCandy: 3, label: "よるガオン" }],
  }),
  monster(14, "よるガオン", "dark", "夜", "よるのもりを しずかに あるくよ。\nこわがりなこを そばで まもってくれる。", {
    evolvesFromId: 13,
    isBaseRewardPokemon: false,
  }),
  monster(15, "かげまる", "dark", "黒", "かげのなかで かくれんぼするのが すき。\nみつかると ちょっと てれるよ。", {
    isBaseRewardPokemon: true,
  }),
  monster(101, "にじルン", "special", "虹", "にじのしずくから うまれた モンスター。\nうれしいきもちで からだが キラキラするよ。", {
    isBaseRewardPokemon: false,
    isLegendary: true,
  }),
  monster(102, "つきもこ", "special", "月", "おつきさまの ひかりが だいすきな モンスター。\nよるになると ふわふわ うかぶよ。", {
    isBaseRewardPokemon: false,
    isLegendary: true,
  }),
  monster(103, "ほしドラ", "special", "竜", "ちいさな ほしを だいじにしている モンスター。\nがんばるこを そらから みまもるよ。", {
    isBaseRewardPokemon: false,
    isLegendary: true,
  }),
];

export function getPokemonTypeLabels(pokemon: PokemonData): string[] {
  const types = (pokemon.types?.length ? pokemon.types : [pokemon.primaryType]).slice(0, 2);
  return types.map((type) => TYPE_LABELS[type]).filter(Boolean);
}

export function formatPokemonTypes(pokemon: PokemonData): string {
  return getPokemonTypeLabels(pokemon).join(" / ");
}

function canAppearAsNormalReward(pokemon: PokemonData): boolean {
  return Boolean(pokemon.isBaseRewardPokemon && !pokemon.isLegendary && !pokemon.isMythical && !pokemon.evolvesFromId);
}

export function getRewardPokemonPool(): PokemonData[] {
  return MOCK_POKEMON.filter(canAppearAsNormalReward);
}

function canAppearAsSpecialGachaPokemon(pokemon: PokemonData): boolean {
  return Boolean((pokemon.isLegendary || pokemon.isMythical) && pokemon.isDefaultForm !== false);
}

export function getSpecialGachaPools(): { legendary: PokemonData[]; mythical: PokemonData[] } {
  const specialPokemon = MOCK_POKEMON.filter(canAppearAsSpecialGachaPokemon);
  return {
    legendary: specialPokemon,
    mythical: [],
  };
}

export function getRandomSpecialGachaPokemon(): { pokemon: PokemonData; category: "legendary" | "mythical" } | null {
  const pool = getSpecialGachaPools().legendary;
  if (pool.length === 0) return null;
  return {
    pokemon: pool[Math.floor(Math.random() * pool.length)],
    category: "legendary",
  };
}

export function getPokemonById(id: number): PokemonData | undefined {
  return MOCK_POKEMON.find((pokemon) => pokemon.id === id);
}

export function getPokemonByRegion(regionId: PokemonRegionId): PokemonData[] {
  return MOCK_POKEMON.filter((pokemon) => pokemon.regionId === regionId);
}

export function getRegionById(regionId: PokemonRegionId): PokemonRegion | undefined {
  return POKEDEX_REGIONS.find((region) => region.id === regionId);
}

export function getRandomRewardPokemon(): PokemonData {
  const pool = getRewardPokemonPool();
  return pool[Math.floor(Math.random() * pool.length)];
}
