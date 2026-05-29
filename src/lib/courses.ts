import type { GameData, LearningCourseId } from "../types";

export const COURSE_ORDER: LearningCourseId[] = [
  "make-number",
  "addition-beginner",
  "addition-normal",
  "addition-advanced",
  "subtraction-beginner",
  "subtraction-intermediate",
  "subtraction-advanced",
];

export const COURSE_LABELS: Record<LearningCourseId, string> = {
  "make-number": "たしたら〇〇",
  "addition-beginner": "たしざん やさしい",
  "addition-normal": "たしざん ふつう",
  "addition-advanced": "たしざん チャレンジ",
  "subtraction-beginner": "ひきざん やさしい",
  "subtraction-intermediate": "ひきざん ふつう",
  "subtraction-advanced": "ひきざん チャレンジ",
};

export const COURSE_UNLOCK_REQUIREMENTS: Partial<Record<LearningCourseId, LearningCourseId>> = {
  "addition-beginner": "make-number",
  "addition-normal": "addition-beginner",
  "subtraction-beginner": "addition-beginner",
  "addition-advanced": "addition-normal",
  "subtraction-intermediate": "subtraction-beginner",
  "subtraction-advanced": "subtraction-intermediate",
};

export function getCourseProgress(data: GameData, courseId: LearningCourseId) {
  return data.courseProgress[courseId];
}

export function getUnlockMessage(courseId: LearningCourseId): string {
  const requiredCourseId = COURSE_UNLOCK_REQUIREMENTS[courseId];
  if (!requiredCourseId) return "あそべるよ";
  return `${COURSE_LABELS[requiredCourseId]} レベル20で あそべるよ`;
}

export function getNewlyUnlockedCourseIds(before: GameData, after: GameData): LearningCourseId[] {
  return COURSE_ORDER.filter((courseId) => !before.courseProgress[courseId]?.unlocked && after.courseProgress[courseId]?.unlocked);
}
