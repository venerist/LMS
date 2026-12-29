export interface ScoreableQuestion {
  questionId: string;
  subjectCode: string;
  points: number;
  correctOptionId: string | null;
  selectedOptionId: string | null;
  selectedOptionWeight: number | null;
}

export interface SubjectScoreSummary {
  score: number;
  correctCount: number;
  answeredCount: number;
  totalQuestions: number;
}

export interface ExamScoreResult {
  totalScore: number;
  correctCount: number;
  answeredCount: number;
  subjectBreakdown: Record<string, SubjectScoreSummary>;
}

export interface SubjectScoringRule {
  method: "binary" | "option_weight";
  correct_points?: number;
  incorrect_points?: number;
  unanswered_points?: number;
}

export type ScoringRules = Record<string, SubjectScoringRule>;

export const BLUEPRINT_BASELINE_RULES: ScoringRules = {
  GENERAL: { method: "binary", correct_points: 5, incorrect_points: 0, unanswered_points: 0 },
  LOGIC: { method: "binary", correct_points: 5, incorrect_points: 0, unanswered_points: 0 },
  PRACTICAL: { method: "option_weight", incorrect_points: 0, unanswered_points: 0 },
};

/**
 * Pure scoring engine matching submit_exam_attempt RPC semantics:
 * - Unanswered: 0 points
 * - Weighted option (e.g., PRACTICAL 1..5): uses selectedOptionWeight
 * - Binary (e.g., GENERAL / LOGIC): full points when correct, 0 otherwise
 */
export function calculateExamScore(items: ScoreableQuestion[], rules: ScoringRules = BLUEPRINT_BASELINE_RULES): ExamScoreResult {
  let totalScore = 0;
  let correctCount = 0;
  let answeredCount = 0;
  const breakdown: Record<string, SubjectScoreSummary> = {};

  for (const item of items) {
    const bucket = (breakdown[item.subjectCode] ??= {
      score: 0,
      correctCount: 0,
      answeredCount: 0,
      totalQuestions: 0,
    });
    bucket.totalQuestions += 1;

    const rule = rules[item.subjectCode] ?? {
      method: item.subjectCode === "PRACTICAL" ? "option_weight" : "binary",
      correct_points: 5,
      incorrect_points: 0,
      unanswered_points: 0,
    } as SubjectScoringRule;
    if (item.selectedOptionId === null) {
      bucket.score += rule.unanswered_points ?? 0;
      totalScore += rule.unanswered_points ?? 0;
      continue;
    }

    answeredCount += 1;
    bucket.answeredCount += 1;

    const isCorrect =
      item.correctOptionId !== null && item.selectedOptionId === item.correctOptionId;
    if (isCorrect) {
      correctCount += 1;
      bucket.correctCount += 1;
    }

    const earned = rule.method === "option_weight"
      ? Math.max(0, item.selectedOptionWeight ?? 0)
      : isCorrect
        ? Math.max(0, rule.correct_points ?? item.points)
        : Math.max(0, rule.incorrect_points ?? 0);

    totalScore += earned;
    bucket.score += earned;
  }

  return {
    totalScore,
    correctCount,
    answeredCount,
    subjectBreakdown: breakdown,
  };
}
