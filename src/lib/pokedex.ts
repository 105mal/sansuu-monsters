import { getPokemonById } from "../data/pokemon";
import type { GameData, PokemonData, PokemonGrowthOption, PokemonType } from "../types";

export const CARD_LEVEL_MAX = 5;

export type ResolvedGrowthOption = {
  type: PokemonGrowthOption["type"];
  target: PokemonData;
  candyType: PokemonType;
  candyCost: number;
  label: string;
  actionLabel: string;
  selectTitle: string;
};

export type ResolvedEvolutionOption = ResolvedGrowthOption & { type: "evolution" };

const GROWTH_LABELS: Record<
  PokemonGrowthOption["type"],
  { actionLabel: string; selectTitle: string }
> = {
  evolution: {
    actionLabel: "しんかする",
    selectTitle: "どのモンスターに しんかする？",
  },
  form: {
    actionLabel: "あたらしいすがた",
    selectTitle: "どのすがたに なる？",
  },
  mega: {
    actionLabel: "メガカード",
    selectTitle: "どのメガカードに する？",
  },
  gigantamax: {
    actionLabel: "キョダイカード",
    selectTitle: "どのキョダイカードに する？",
  },
};

export function getCardLevel(data: GameData, pokemon: PokemonData): number {
  const rawLevel = data.pokemonCards[String(pokemon.id)]?.shinyLevel;
  return typeof rawLevel === "number" && Number.isFinite(rawLevel)
    ? Math.max(0, Math.min(CARD_LEVEL_MAX, Math.round(rawLevel)))
    : 0;
}

function resolveGrowthOption(pokemon: PokemonData, option: PokemonGrowthOption): ResolvedGrowthOption | undefined {
  const target = getPokemonById(option.toPokemonId);
  if (!target) return undefined;
  const labels = GROWTH_LABELS[option.type];
  return {
    type: option.type,
    target,
    candyType: option.candyType ?? pokemon.primaryType,
    candyCost: option.candyCost,
    label: option.label ?? target.nameJa,
    actionLabel: option.actionLabel ?? labels.actionLabel,
    selectTitle: option.selectTitle ?? labels.selectTitle,
  };
}

function resolveEvolution(pokemon: PokemonData): ResolvedGrowthOption[] {
  return (pokemon.evolutions ?? [])
    .map((evolution) =>
      resolveGrowthOption(pokemon, {
        type: "evolution",
        toPokemonId: evolution.toPokemonId,
        candyType: evolution.requiredCandyType,
        candyCost: evolution.requiredCandy,
        label: evolution.label,
      }),
    )
    .filter((option): option is ResolvedGrowthOption => Boolean(option));
}

function resolveFormOptions(
  pokemon: PokemonData,
  options: NonNullable<PokemonData["regionalForms"]>,
): ResolvedGrowthOption[] {
  return options
    .map((form) =>
      resolveGrowthOption(pokemon, {
        type: "form",
        toPokemonId: form.toPokemonId,
        candyType: form.requiredCandyType,
        candyCost: form.requiredCandy,
        label: form.label,
      }),
    )
    .filter((option): option is ResolvedGrowthOption => Boolean(option));
}

function resolveSpecialForms(pokemon: PokemonData): ResolvedGrowthOption[] {
  return (pokemon.specialForms ?? [])
    .map((form) =>
      resolveGrowthOption(pokemon, {
        type: form.kind,
        toPokemonId: form.toPokemonId,
        candyType: form.requiredCandyType,
        candyCost: form.requiredCandy,
        label: form.label,
      }),
    )
    .filter((option): option is ResolvedGrowthOption => Boolean(option));
}

export function getGrowthOptions(pokemon: PokemonData): ResolvedGrowthOption[] {
  const modernOptions = [
    ...resolveEvolution(pokemon),
    ...resolveFormOptions(pokemon, pokemon.regionalForms ?? []),
    ...resolveFormOptions(pokemon, pokemon.formChanges ?? []),
    ...resolveFormOptions(pokemon, pokemon.alternateForms ?? []),
    ...resolveSpecialForms(pokemon),
  ];

  if (modernOptions.length > 0) return modernOptions;

  if (pokemon.growthOptions?.length) {
    return pokemon.growthOptions
      .map((option) => resolveGrowthOption(pokemon, option))
      .filter((option): option is ResolvedGrowthOption => Boolean(option));
  }

  if (pokemon.evolutionOptions?.length) {
    return pokemon.evolutionOptions
      .map((option) => resolveGrowthOption(pokemon, { ...option, type: "evolution" }))
      .filter((option): option is ResolvedGrowthOption => Boolean(option));
  }

  if (!pokemon.evolvesToId) return [];
  const target = getPokemonById(pokemon.evolvesToId);
  if (!target) return [];
  return [
    {
      type: "evolution",
      target,
      candyType: pokemon.primaryType,
      candyCost: pokemon.evolutionCandyCost ?? 3,
      label: target.nameJa,
      actionLabel: GROWTH_LABELS.evolution.actionLabel,
      selectTitle: GROWTH_LABELS.evolution.selectTitle,
    },
  ];
}

export function getEvolutionOptions(pokemon: PokemonData): ResolvedEvolutionOption[] {
  return getGrowthOptions(pokemon).filter(
    (option): option is ResolvedEvolutionOption => option.type === "evolution",
  );
}

export function getCardLevelCandyCost(data: GameData, pokemon: PokemonData): number {
  const nextLevel = Math.min(CARD_LEVEL_MAX, getCardLevel(data, pokemon) + 1);
  return Math.max(2, nextLevel + 1);
}

export function usesRainbowCandyForCardLevel(pokemon: PokemonData): boolean {
  return Boolean(pokemon.isLegendary || pokemon.isMythical);
}

export function getCandyCountForPokemon(data: GameData, pokemon: PokemonData): number {
  if (usesRainbowCandyForCardLevel(pokemon)) return data.rainbowCandy;
  return data.candiesByType[pokemon.primaryType] ?? 0;
}

export function getCandyCountForGrowth(data: GameData, option: ResolvedGrowthOption): number {
  return data.candiesByType[option.candyType] ?? 0;
}

export function getCandyCountForEvolution(data: GameData, option: ResolvedEvolutionOption): number {
  return getCandyCountForGrowth(data, option);
}

export function canUseGrowthOption(data: GameData, option: ResolvedGrowthOption): boolean {
  return getCandyCountForGrowth(data, option) >= option.candyCost;
}

export function isGrowthTargetOwned(data: GameData, option: ResolvedGrowthOption): boolean {
  return Boolean(data.pokemonCards[String(option.target.id)]?.owned);
}

export function canUseEvolutionOption(data: GameData, option: ResolvedEvolutionOption): boolean {
  return !isGrowthTargetOwned(data, option) && canUseGrowthOption(data, option);
}

export function canUseAnyGrowthOption(pokemon: PokemonData, data: GameData): boolean {
  const card = data.pokemonCards[String(pokemon.id)];
  if (!card?.owned) return false;
  return getGrowthOptions(pokemon).some((option) =>
    option.type === "evolution" ? !isGrowthTargetOwned(data, option) && canUseGrowthOption(data, option) : canUseGrowthOption(data, option),
  );
}

export function canEvolve(pokemon: PokemonData, data: GameData): boolean {
  const card = data.pokemonCards[String(pokemon.id)];
  if (!card?.owned) return false;
  return getEvolutionOptions(pokemon).some((option) => canUseEvolutionOption(data, option));
}

export function canLevelUpCard(pokemon: PokemonData, data: GameData): boolean {
  const card = data.pokemonCards[String(pokemon.id)];
  if (!card?.owned || getCardLevel(data, pokemon) >= CARD_LEVEL_MAX) return false;
  return getCandyCountForPokemon(data, pokemon) >= getCardLevelCandyCost(data, pokemon);
}
