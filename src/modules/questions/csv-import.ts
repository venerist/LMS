import { OPTION_LABELS, type OptionLabel } from "./csv-types";

export interface ParsedCsvRow {
  rowNumber: number;
  subjectCode: string;
  topicSlug: string | null;
  questionText: string;
  difficulty: number | null;
  points: number;
  options: Array<{ option_label: OptionLabel; option_text: string }>;
  correctOptionLabel: OptionLabel | null;
  explanation: string | null;
}

export interface CsvImportValidationResult {
  validRows: ParsedCsvRow[];
  errors: Array<{ rowNumber: number; message: string }>;
}

const REQUIRED_HEADERS = ["subject_code", "question_text", "option_a", "option_b"];

/**
 * Minimal RFC-4180-compatible CSV line parser supporting quoted fields and escaped quotes.
 */
function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      fields.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  fields.push(current);
  return fields.map((f) => f.trim());
}

export function validateQuestionCsv(csvText: string): CsvImportValidationResult {
  const rawLines = csvText
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .filter((l) => l.trim().length > 0);

  if (rawLines.length < 2) {
    return {
      validRows: [],
      errors: [{ rowNumber: 1, message: "CSV must include a header row and at least one data row" }],
    };
  }

  const headers = parseCsvLine(rawLines[0]).map((h) => h.toLowerCase());
  for (const required of REQUIRED_HEADERS) {
    if (!headers.includes(required)) {
      return {
        validRows: [],
        errors: [{ rowNumber: 1, message: `Missing required header: ${required}` }],
      };
    }
  }

  const idx = (name: string) => headers.indexOf(name);
  const validRows: ParsedCsvRow[] = [];
  const errors: Array<{ rowNumber: number; message: string }> = [];

  for (let i = 1; i < rawLines.length; i++) {
    const rowNumber = i + 1;
    const cols = parseCsvLine(rawLines[i]);
    const get = (name: string) => {
      const colIdx = idx(name);
      return colIdx >= 0 ? (cols[colIdx] ?? "").trim() : "";
    };

    const subjectCode = get("subject_code").toUpperCase();
    const questionText = get("question_text");
    const topicSlug = get("topic_slug").toLowerCase() || null;
    const explanation = get("explanation") || null;

    if (!subjectCode) {
      errors.push({ rowNumber, message: "subject_code is required" });
      continue;
    }
    if (questionText.length < 5) {
      errors.push({ rowNumber, message: "question_text must be at least 5 characters" });
      continue;
    }

    const difficultyRaw = get("difficulty");
    let difficulty: number | null = null;
    if (difficultyRaw) {
      const d = Number(difficultyRaw);
      if (!Number.isInteger(d) || d < 1 || d > 5) {
        errors.push({ rowNumber, message: "difficulty must be an integer between 1 and 5" });
        continue;
      }
      difficulty = d;
    }

    const pointsRaw = get("points");
    let points = 1;
    if (pointsRaw) {
      const p = Number(pointsRaw);
      if (!Number.isFinite(p) || p < 0 || p > 1000) {
        errors.push({ rowNumber, message: "points must be a number between 0 and 1000" });
        continue;
      }
      points = p;
    }

    const options: Array<{ option_label: OptionLabel; option_text: string }> = [];
    for (const label of OPTION_LABELS) {
      const text = get(`option_${label.toLowerCase()}`);
      if (text) options.push({ option_label: label, option_text: text });
    }
    if (options.length < 2) {
      errors.push({ rowNumber, message: "At least two options (e.g. option_a, option_b) are required" });
      continue;
    }

    const correctRaw = get("correct_option").toUpperCase();
    let correctOptionLabel: OptionLabel | null = null;
    if (correctRaw) {
      if (!(OPTION_LABELS as readonly string[]).includes(correctRaw)) {
        errors.push({ rowNumber, message: "correct_option must be one of A, B, C, D, E" });
        continue;
      }
      if (!options.some((o) => o.option_label === correctRaw)) {
        errors.push({ rowNumber, message: `correct_option ${correctRaw} has no matching option text` });
        continue;
      }
      correctOptionLabel = correctRaw as OptionLabel;
    }

    validRows.push({
      rowNumber,
      subjectCode,
      topicSlug,
      questionText,
      difficulty,
      points,
      options,
      correctOptionLabel,
      explanation,
    });
  }

  return { validRows, errors };
}
