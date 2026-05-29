import type { SoundSettings } from "../types";

export const SE_TYPES = [
  "tap",
  "confirm",
  "stepCorrect",
  "correct",
  "wrong",
  "reward",
  "kira",
  "evolution",
  "gachaCharge",
  "gacha",
] as const;

export type SeType = (typeof SE_TYPES)[number];

type ToneStep = {
  frequency: number;
  endFrequency?: number;
  duration: number;
  delay?: number;
  type?: OscillatorType;
  volume?: number;
};

const sePatterns: Record<SeType, ToneStep[]> = {
  tap: [{ frequency: 520, duration: 0.045, type: "sine", volume: 0.028 }],
  confirm: [
    { frequency: 659.25, duration: 0.055, type: "triangle", volume: 0.036 },
    { frequency: 987.77, duration: 0.09, delay: 0.055, type: "triangle", volume: 0.038 },
  ],
  stepCorrect: [
    { frequency: 880, duration: 0.045, type: "sine", volume: 0.03 },
    { frequency: 1174.66, duration: 0.075, delay: 0.045, type: "sine", volume: 0.028 },
  ],
  correct: [
    { frequency: 1174.66, duration: 0.13, type: "triangle", volume: 0.046 },
    { frequency: 2349.32, duration: 0.09, delay: 0.01, type: "sine", volume: 0.014 },
    { frequency: 880, duration: 0.22, delay: 0.2, type: "triangle", volume: 0.048 },
    { frequency: 1760, duration: 0.13, delay: 0.215, type: "sine", volume: 0.014 },
  ],
  wrong: [
    { frequency: 246.94, duration: 0.09, type: "sine", volume: 0.026 },
    { frequency: 220, duration: 0.12, delay: 0.075, type: "sine", volume: 0.024 },
  ],
  reward: [
    { frequency: 392, duration: 0.09, type: "triangle", volume: 0.04 },
    { frequency: 523.25, duration: 0.09, delay: 0.105, type: "triangle", volume: 0.043 },
    { frequency: 659.25, duration: 0.09, delay: 0.21, type: "triangle", volume: 0.045 },
    { frequency: 783.99, duration: 0.1, delay: 0.315, type: "triangle", volume: 0.046 },
    { frequency: 987.77, duration: 0.12, delay: 0.43, type: "triangle", volume: 0.045 },
    { frequency: 1318.51, duration: 0.22, delay: 0.57, type: "triangle", volume: 0.043 },
    { frequency: 1975.53, duration: 0.12, delay: 0.78, type: "sine", volume: 0.023 },
  ],
  kira: [
    { frequency: 987.77, duration: 0.06, type: "sine", volume: 0.034 },
    { frequency: 1318.51, duration: 0.08, delay: 0.07, type: "sine", volume: 0.032 },
    { frequency: 1567.98, duration: 0.1, delay: 0.15, type: "sine", volume: 0.028 },
  ],
  evolution: [
    { frequency: 392, duration: 0.08, type: "triangle", volume: 0.036 },
    { frequency: 523.25, duration: 0.08, delay: 0.08, type: "triangle", volume: 0.036 },
    { frequency: 783.99, duration: 0.14, delay: 0.16, type: "triangle", volume: 0.036 },
  ],
  gachaCharge: [
    { frequency: 164.81, endFrequency: 329.63, duration: 3.25, type: "sine", volume: 0.018 },
    { frequency: 329.63, endFrequency: 659.25, duration: 2.85, delay: 0.22, type: "triangle", volume: 0.014 },
    { frequency: 493.88, duration: 0.08, delay: 0.42, type: "sine", volume: 0.014 },
    { frequency: 587.33, duration: 0.08, delay: 0.72, type: "sine", volume: 0.015 },
    { frequency: 659.25, duration: 0.08, delay: 1.02, type: "sine", volume: 0.016 },
    { frequency: 783.99, duration: 0.09, delay: 1.34, type: "sine", volume: 0.017 },
    { frequency: 987.77, duration: 0.09, delay: 1.68, type: "sine", volume: 0.018 },
    { frequency: 1174.66, duration: 0.1, delay: 2.04, type: "sine", volume: 0.018 },
    { frequency: 1318.51, duration: 0.1, delay: 2.42, type: "sine", volume: 0.019 },
    { frequency: 1567.98, duration: 0.16, delay: 2.86, type: "sine", volume: 0.02 },
  ],
  gacha: [
    { frequency: 196, endFrequency: 392, duration: 0.46, type: "sine", volume: 0.024 },
    { frequency: 392, duration: 0.1, delay: 0.18, type: "triangle", volume: 0.032 },
    { frequency: 587.33, duration: 0.09, delay: 0.29, type: "triangle", volume: 0.035 },
    { frequency: 783.99, duration: 0.1, delay: 0.4, type: "triangle", volume: 0.037 },
    { frequency: 1046.5, duration: 0.12, delay: 0.53, type: "triangle", volume: 0.038 },
    { frequency: 1567.98, duration: 0.08, delay: 0.68, type: "sine", volume: 0.026 },
    { frequency: 1760, duration: 0.07, delay: 0.79, type: "sine", volume: 0.022 },
    { frequency: 2093, duration: 0.18, delay: 0.91, type: "sine", volume: 0.024 },
    { frequency: 783.99, endFrequency: 1567.98, duration: 0.34, delay: 1.02, type: "triangle", volume: 0.02 },
  ],
};

export function isSeType(type: string): type is SeType {
  return SE_TYPES.includes(type as SeType);
}

let audioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioContextConstructor = window.AudioContext ?? window.webkitAudioContext;
  if (!AudioContextConstructor) return null;

  try {
    audioContext = audioContext ?? new AudioContextConstructor();
    return audioContext;
  } catch {
    return null;
  }
}

function playTone(context: AudioContext, step: ToneStep, startAt: number) {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const volume = step.volume ?? 0.03;
  const attackEnd = startAt + 0.008;
  const endAt = startAt + step.duration;

  oscillator.type = step.type ?? "sine";
  oscillator.frequency.setValueAtTime(step.frequency, startAt);
  if (step.endFrequency) {
    oscillator.frequency.exponentialRampToValueAtTime(step.endFrequency, endAt);
  }
  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.exponentialRampToValueAtTime(volume, attackEnd);
  gain.gain.exponentialRampToValueAtTime(0.0001, endAt);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(startAt);
  oscillator.stop(endAt + 0.02);
}

export function playSe(type: SeType, soundSettings?: SoundSettings): void {
  if (soundSettings?.seEnabled === false) return;

  try {
    const pattern = sePatterns[type];
    if (!pattern) return;
    const context = getAudioContext();
    if (!context) return;
    if (context.state === "suspended") {
      void context.resume().catch(() => undefined);
    }

    const now = context.currentTime;
    for (const step of pattern) {
      playTone(context, step, now + (step.delay ?? 0));
    }
  } catch {
    // Audio is optional. Browser blocks or device limitations should never affect play.
  }
}
