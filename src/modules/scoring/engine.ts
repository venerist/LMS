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

/**
 * Pure scoring engine matching submit_exam_attempt RPC semantics:
 * - Unanswered: 0 points
 * - Weighted option (e.g., PRACTICAL 1..5): uses selectedOptionWeight
 * - Binary (e.g., GENERAL / LOGIC): full points when correct, 0 otherwise
 */
export function calculateExamScore(items: ScoreableQuestion[]): ExamScoreResult {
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

    if (item.selectedOptionId === null) {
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

    let earned = 0;
    if (item.selectedOptionWeight !== null) {
      earned = Math.max(0, item.selectedOptionWeight);
    } else if (isCorrect) {
      earned = Math.max(0, item.points);
    }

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
