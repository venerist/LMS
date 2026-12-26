import test from "node:test";
import assert from "node:assert/strict";
import { calculateExamScore } from "../../src/modules/scoring/engine";

test("calculateExamScore handles GENERAL, LOGIC, and PRACTICAL weighted scoring", () => {
  const result = calculateExamScore([
    {
      questionId: "q1",
      subjectCode: "GENERAL",
      points: 5,
      correctOptionId: "opt-a",
      selectedOptionId: "opt-a",
      selectedOptionWeight: null,
    },
    {
      questionId: "q2",
      subjectCode: "GENERAL",
      points: 5,
      correctOptionId: "opt-b",
      selectedOptionId: "opt-c",
      selectedOptionWeight: null,
    },
    {
      questionId: "q3",
      subjectCode: "LOGIC",
      points: 5,
      correctOptionId: "opt-d",
      selectedOptionId: null,
      selectedOptionWeight: null,
    },
    {
      questionId: "q4",
      subjectCode: "PRACTICAL",
      points: 5,
      correctOptionId: null,
      selectedOptionId: "opt-e",
      selectedOptionWeight: 4,
    },
  ]);

  assert.equal(result.totalScore, 9);
  assert.equal(result.correctCount, 1);
  assert.equal(result.answeredCount, 3);
  assert.deepEqual(result.subjectBreakdown.GENERAL, {
    score: 5,
    correctCount: 1,
    answeredCount: 2,
    totalQuestions: 2,
  });
  assert.deepEqual(result.subjectBreakdown.LOGIC, {
    score: 0,
    correctCount: 0,
    answeredCount: 0,
    totalQuestions: 1,
  });
  assert.deepEqual(result.subjectBreakdown.PRACTICAL, {
    score: 4,
    correctCount: 0,
    answeredCount: 1,
    totalQuestions: 1,
  });
});

test("calculateExamScore returns zeros for completely unanswered exam", () => {
  const result = calculateExamScore([
    {
      questionId: "q1",
      subjectCode: "GENERAL",
      points: 5,
      correctOptionId: "opt-a",
      selectedOptionId: null,
      selectedOptionWeight: null,
    },
  ]);

  assert.equal(result.totalScore, 0);
  assert.equal(result.correctCount, 0);
  assert.equal(result.answeredCount, 0);
});
