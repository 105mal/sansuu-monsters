import type { MathProblem, PlayStage } from "../types";

const TARGETS_BY_STAGE: Record<Exclude<PlayStage, "additionBeginner" | "additionNormal" | "subtractionBeginner" | "subtractionNormal">, number[]> = {
  target5to7: [5, 6, 7],
  target8to10: [8, 9, 10],
  target5to10: [5, 6, 7, 8, 9, 10],
};

function shuffle<T>(items: T[]): T[] {
  const next = [...items];
  for (let index = next.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [next[index], next[swapIndex]] = [next[swapIndex], next[index]];
  }
  return next;
}

export function makeProblemSet(stage: PlayStage, count = 5): MathProblem[] {
  if (stage === "additionBeginner") {
    return makeAdditionBeginnerProblemSet(count);
  }
  if (stage === "additionNormal") {
    return makeAdditionNormalProblemSet(count);
  }
  if (stage === "subtractionBeginner") {
    return makeSubtractionBeginnerProblemSet(count);
  }
  if (stage === "subtractionNormal") {
    return makeSubtractionNormalProblemSet(count);
  }

  const targets = TARGETS_BY_STAGE[stage];
  const allCandidates = shuffle(
    targets.flatMap((target) =>
      Array.from({ length: target + 1 }, (_, shown) => ({
        id: `${target}-${shown}-${target - shown}`,
        kind: "make-number" as const,
        target,
        shown,
        answer: target - shown,
      })),
    ),
  );

  const selected: MathProblem[] = [];
  let zeroAnswerCount = 0;

  while (selected.length < count && allCandidates.length > 0) {
    const previous = selected.at(-1);
    const candidateIndex = allCandidates.findIndex((candidate) => {
      const isSameAsPrevious = previous?.id === candidate.id;
      const isDuplicate = selected.some((problem) => problem.id === candidate.id);
      const overusesZero = candidate.answer === 0 && zeroAnswerCount >= 1;
      const sameTargetRun =
        selected.length >= 2 &&
        selected[selected.length - 1].target === candidate.target &&
        selected[selected.length - 2].target === candidate.target;
      return !isSameAsPrevious && !isDuplicate && !overusesZero && !sameTargetRun;
    });

    const fallbackIndex = candidateIndex >= 0 ? candidateIndex : 0;
    const [candidate] = allCandidates.splice(fallbackIndex, 1);
    if (candidate.answer === 0) zeroAnswerCount += 1;
    selected.push(candidate);
  }

  return selected;
}

function makeAdditionBeginnerProblemSet(count = 5): MathProblem[] {
  const allCandidates = shuffle(
    Array.from({ length: 11 }, (_, addendA) =>
      Array.from({ length: 11 }, (_, addendB) => ({
        id: `addition-${addendA}-${addendB}`,
        kind: "addition" as const,
        target: addendA + addendB,
        shown: addendA,
        addendA,
        addendB,
        answer: addendA + addendB,
      })),
    )
      .flat()
      .filter((problem) => problem.answer <= 10),
  );

  const selected: MathProblem[] = [];
  let zeroAddendCount = 0;

  while (selected.length < count && allCandidates.length > 0) {
    const previous = selected.at(-1);
    const candidateIndex = allCandidates.findIndex((candidate) => {
      const isSameAsPrevious = previous?.id === candidate.id;
      const isDuplicate = selected.some((problem) => problem.id === candidate.id);
      const includesZero = candidate.addendA === 0 || candidate.addendB === 0;
      const overusesZero = includesZero && zeroAddendCount >= 1;
      const sameAnswerRun =
        selected.length >= 2 &&
        selected[selected.length - 1].answer === candidate.answer &&
        selected[selected.length - 2].answer === candidate.answer;
      return !isSameAsPrevious && !isDuplicate && !overusesZero && !sameAnswerRun;
    });

    const fallbackIndex = candidateIndex >= 0 ? candidateIndex : 0;
    const [candidate] = allCandidates.splice(fallbackIndex, 1);
    if (candidate.addendA === 0 || candidate.addendB === 0) zeroAddendCount += 1;
    selected.push(candidate);
  }

  return selected;
}

function makeAdditionNormalProblemSet(count = 5): MathProblem[] {
  const allCandidates = shuffle(
    Array.from({ length: 4 }, (_, index) => index + 6)
      .flatMap((addendA) =>
        Array.from({ length: 8 }, (_, index) => index + 2).map((addendB) => ({
          id: `addition-normal-${addendA}-${addendB}`,
          kind: "addition" as const,
          target: addendA + addendB,
          shown: addendA,
          addendA,
          addendB,
          answer: addendA + addendB,
        })),
      )
      .filter((problem) => {
        const needToMakeTen = 10 - problem.addendA;
        const isCarryingAddition = problem.answer >= 11 && problem.answer <= 18;
        const canSplitRightAddendToMakeTen = problem.addendB > needToMakeTen;
        return isCarryingAddition && canSplitRightAddendToMakeTen;
      }),
  );

  const selected: MathProblem[] = [];

  while (selected.length < count && allCandidates.length > 0) {
    const previous = selected.at(-1);
    const candidateIndex = allCandidates.findIndex((candidate) => {
      const isSameAsPrevious = previous?.id === candidate.id;
      const isDuplicate = selected.some((problem) => problem.id === candidate.id);
      const sameAnswerRun =
        selected.length >= 2 &&
        selected[selected.length - 1].answer === candidate.answer &&
        selected[selected.length - 2].answer === candidate.answer;
      const sameAddendRun =
        selected.length >= 2 &&
        selected[selected.length - 1].addendA === candidate.addendA &&
        selected[selected.length - 2].addendA === candidate.addendA;
      return !isSameAsPrevious && !isDuplicate && !sameAnswerRun && !sameAddendRun;
    });

    const fallbackIndex = candidateIndex >= 0 ? candidateIndex : 0;
    const [candidate] = allCandidates.splice(fallbackIndex, 1);
    selected.push(candidate);
  }

  return selected;
}

function makeSubtractionBeginnerProblemSet(count = 5): MathProblem[] {
  const allCandidates = shuffle(
    Array.from({ length: 9 }, (_, index) => index + 2)
      .flatMap((minuend) =>
        Array.from({ length: Math.min(9, minuend) }, (_, index) => index + 1).map((subtrahend) => ({
          id: `subtraction-beginner-${minuend}-${subtrahend}`,
          kind: "subtraction" as const,
          target: minuend,
          shown: subtrahend,
          minuend,
          subtrahend,
          answer: minuend - subtrahend,
        })),
      )
      .filter((problem) => problem.answer >= 0 && problem.answer <= 9),
  );

  const selected: MathProblem[] = [];

  while (selected.length < count && allCandidates.length > 0) {
    const previous = selected.at(-1);
    const candidateIndex = allCandidates.findIndex((candidate) => {
      const isSameAsPrevious = previous?.id === candidate.id;
      const isDuplicate = selected.some((problem) => problem.id === candidate.id);
      const sameAnswerRun =
        selected.length >= 2 &&
        selected[selected.length - 1].answer === candidate.answer &&
        selected[selected.length - 2].answer === candidate.answer;
      return !isSameAsPrevious && !isDuplicate && !sameAnswerRun;
    });

    const fallbackIndex = candidateIndex >= 0 ? candidateIndex : 0;
    const [candidate] = allCandidates.splice(fallbackIndex, 1);
    selected.push(candidate);
  }

  return selected;
}

function makeSubtractionNormalProblemSet(count = 5): MathProblem[] {
  const allCandidates = shuffle(
    Array.from({ length: 8 }, (_, index) => index + 11)
      .flatMap((minuend) =>
        Array.from({ length: 8 }, (_, index) => index + 2).map((subtrahend) => ({
          id: `subtraction-normal-${minuend}-${subtrahend}`,
          kind: "subtraction" as const,
          target: minuend,
          shown: subtrahend,
          minuend,
          subtrahend,
          answer: minuend - subtrahend,
        })),
      )
      .filter((problem) => {
        const ones = problem.minuend - 10;
        return ones < problem.subtrahend && problem.answer >= 2 && problem.answer <= 9;
      }),
  );

  const selected: MathProblem[] = [];

  while (selected.length < count && allCandidates.length > 0) {
    const previous = selected.at(-1);
    const candidateIndex = allCandidates.findIndex((candidate) => {
      const isSameAsPrevious = previous?.id === candidate.id;
      const isDuplicate = selected.some((problem) => problem.id === candidate.id);
      const sameAnswerRun =
        selected.length >= 2 &&
        selected[selected.length - 1].answer === candidate.answer &&
        selected[selected.length - 2].answer === candidate.answer;
      const sameSubtrahendRun =
        selected.length >= 2 &&
        selected[selected.length - 1].subtrahend === candidate.subtrahend &&
        selected[selected.length - 2].subtrahend === candidate.subtrahend;
      return !isSameAsPrevious && !isDuplicate && !sameAnswerRun && !sameSubtrahendRun;
    });

    const fallbackIndex = candidateIndex >= 0 ? candidateIndex : 0;
    const [candidate] = allCandidates.splice(fallbackIndex, 1);
    selected.push(candidate);
  }

  return selected;
}
