import test from "node:test";
import assert from "node:assert/strict";
import { validateQuestionCsv } from "../../src/modules/questions/csv-import";

test("validateQuestionCsv accepts valid CSV with quoted fields", () => {
  const csv = [
    "subject_code,topic_slug,question_text,difficulty,points,option_a,option_b,option_c,correct_option,explanation",
    'GENERAL,basics,"What is 2 + 2, really?",2,5,3,4,5,B,"Simple addition"',
  ].join("\n");

  const result = validateQuestionCsv(csv);
  assert.equal(result.errors.length, 0);
  assert.equal(result.validRows.length, 1);
  assert.equal(result.validRows[0].subjectCode, "GENERAL");
  assert.equal(result.validRows[0].questionText, "What is 2 + 2, really?");
  assert.equal(result.validRows[0].points, 5);
  assert.equal(result.validRows[0].correctOptionLabel, "B");
});

test("validateQuestionCsv rejects missing required headers", () => {
  const csv = "subject_code,question_text\nGENERAL,Hello world?";
  const result = validateQuestionCsv(csv);
  assert.equal(result.validRows.length, 0);
  assert.ok(result.errors.length > 0);
  assert.match(result.errors[0].message, /Missing required header/);
});

test("validateQuestionCsv rejects correct_option without matching option", () => {
  const csv = [
    "subject_code,question_text,option_a,option_b,correct_option",
    "LOGIC,Choose the valid option.,Yes,No,D",
  ].join("\n");

  const result = validateQuestionCsv(csv);
  assert.equal(result.validRows.length, 0);
  assert.equal(result.errors.length, 1);
  assert.match(result.errors[0].message, /has no matching option/);
});
