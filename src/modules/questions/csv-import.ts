import { OPTION_LABELS, type OptionLabel } from "./csv-types";

export type ImportReviewStatus = "BELUM DIVERIFIKASI" | "PERBAIKI" | "TERVERIFIKASI";
export interface ParsedCsvRow {
  rowNumber: number;
  sourceFile: string;
  sourceNumber: string;
  category: "TWK" | "TIU" | "TKP";
  subjectCode: "GENERAL" | "LOGIC" | "PRACTICAL";
  questionText: string;
  options: Array<{ option_label: OptionLabel; option_text: string; option_weight: number | null }>;
  correctOptionLabel: OptionLabel | null;
  explanation: string | null;
  reviewStatus: ImportReviewStatus;
  reviewNote: string | null;
}

export interface CsvImportValidationResult {
  validRows: ParsedCsvRow[];
  errors: Array<{ rowNumber: number; message: string }>;
}

const REQUIRED_HEADERS = [
  "sumber_file", "nomor", "kategori", "soal", "opsi_a", "opsi_b", "opsi_c", "opsi_d", "opsi_e",
  "kunci", "pembahasan", "poin_a", "poin_b", "poin_c", "poin_d", "poin_e", "status", "catatan",
];
const CATEGORY_MAP = { TWK: "GENERAL", TIU: "LOGIC", TKP: "PRACTICAL" } as const;
const REVIEW_STATUSES: readonly ImportReviewStatus[] = ["BELUM DIVERIFIKASI", "PERBAIKI", "TERVERIFIKASI"];

function parseCsvRecords(text: string): string[][] {
  const records: string[][] = [];
  let record: string[] = [];
  let field = "";
  let quoted = false;
  let afterQuote = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (char === '"') { quoted = false; afterQuote = true; }
      else field += char;
      continue;
    }
    if (afterQuote && char !== "," && char !== "\r" && char !== "\n" && !/\s/.test(char)) {
      throw new Error("Karakter setelah kutip penutup CSV tidak valid");
    }
    if (char === '"') {
      if (field.length === 0 && !afterQuote) quoted = true;
      else throw new Error("Kutip CSV muncul di posisi yang tidak valid");
    }
    else if (char === ",") { record.push(field.trim()); field = ""; afterQuote = false; }
    else if (char === "\r" || char === "\n") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      record.push(field.trim());
      if (record.some((value) => value.length > 0)) records.push(record);
      record = []; field = ""; afterQuote = false;
    } else { field += char; afterQuote = false; }
  }
  if (quoted) throw new Error("Kutip CSV tidak ditutup");
  if (field.length > 0 || record.length > 0) { record.push(field.trim()); records.push(record); }
  return records;
}

function normalizeQuestion(text: string) {
  return text.trim().toLocaleLowerCase("id-ID").replace(/\s+/g, " ");
}

export function normalizeQuestionText(text: string) {
  return normalizeQuestion(text);
}

export function findQuestionCsvDuplicates(rows: ParsedCsvRow[]) {
  const sourceKeys = new Set<string>();
  const questionTexts = new Set<string>();
  const duplicates: Array<{ rowNumber: number; reason: string }> = [];
  for (const row of rows) {
    const sourceKey = `${row.sourceFile.toLocaleLowerCase("id-ID")}\u0000${row.sourceNumber.toLocaleLowerCase("id-ID")}`;
    const questionKey = normalizeQuestion(row.questionText);
    if (sourceKeys.has(sourceKey)) {
      duplicates.push({ rowNumber: row.rowNumber, reason: "source_file + nomor berulang dalam CSV" });
      continue;
    }
    if (questionTexts.has(questionKey)) {
      duplicates.push({ rowNumber: row.rowNumber, reason: "teks soal berulang dalam CSV" });
      continue;
    }
    sourceKeys.add(sourceKey);
    questionTexts.add(questionKey);
  }
  return duplicates;
}

export function validateQuestionCsv(csvText: string): CsvImportValidationResult {
  let records: string[][];
  try { records = parseCsvRecords(csvText.replace(/^\uFEFF/, "")); }
  catch (error) { return { validRows: [], errors: [{ rowNumber: 1, message: error instanceof Error ? error.message : "CSV tidak valid" }] }; }
  if (records.length < 2) return { validRows: [], errors: [{ rowNumber: 1, message: "CSV harus berisi header dan minimal satu baris soal" }] };

  const headers = records[0].map((header) => header.trim().toLocaleLowerCase("id-ID"));
  const missing = REQUIRED_HEADERS.filter((header) => !headers.includes(header));
  if (missing.length) return { validRows: [], errors: [{ rowNumber: 1, message: `Kolom wajib tidak ada: ${missing.join(", ")}` }] };
  if (new Set(headers).size !== headers.length) return { validRows: [], errors: [{ rowNumber: 1, message: "Nama kolom CSV duplikat" }] };
  const indexes = new Map(headers.map((header, index) => [header, index]));
  const validRows: ParsedCsvRow[] = [];
  const errors: Array<{ rowNumber: number; message: string }> = [];

  for (let index = 1; index < records.length; index++) {
    const rowNumber = index + 1;
    const values = records[index];
    const get = (name: string) => values[indexes.get(name)!]?.trim() ?? "";
    if (values.length !== headers.length) { errors.push({ rowNumber, message: "Jumlah kolom baris tidak sesuai header" }); continue; }
    const sourceFile = get("sumber_file").trim();
    const sourceNumber = get("nomor").trim();
    const category = get("kategori").toLocaleUpperCase("id-ID") as keyof typeof CATEGORY_MAP;
    const questionText = get("soal");
    if (!sourceFile || !sourceNumber || !questionText) { errors.push({ rowNumber, message: "sumber_file, nomor, dan soal wajib diisi" }); continue; }
    if (!CATEGORY_MAP[category]) { errors.push({ rowNumber, message: `kategori tidak dikenal: ${get("kategori")}` }); continue; }

    const options: ParsedCsvRow["options"] = [];
    let badOption = false;
    for (const label of OPTION_LABELS) {
      const optionText = get(`opsi_${label.toLowerCase()}`);
      const weightText = get(`poin_${label.toLowerCase()}`);
      if (!optionText) { errors.push({ rowNumber, message: `opsi_${label.toLowerCase()} wajib diisi` }); badOption = true; break; }
      let optionWeight: number | null = null;
      if (weightText) {
        optionWeight = Number(weightText);
        if (!Number.isFinite(optionWeight) || optionWeight < 0 || optionWeight > 1000) {
          errors.push({ rowNumber, message: `poin_${label.toLowerCase()} harus berupa angka 0–1000` }); badOption = true; break;
        }
      }
      options.push({ option_label: label, option_text: optionText, option_weight: optionWeight });
    }
    if (badOption) continue;
    const normalizedOptions = options.map((option) => normalizeQuestion(option.option_text));
    if (new Set(normalizedOptions).size !== normalizedOptions.length) { errors.push({ rowNumber, message: "Opsi dalam satu soal tidak boleh kembar" }); continue; }

    const subjectCode = CATEGORY_MAP[category];
    const rawKey = get("kunci").toUpperCase();
    let correctOptionLabel: OptionLabel | null = null;
    if (subjectCode !== "PRACTICAL" && !rawKey) { errors.push({ rowNumber, message: "kunci wajib diisi untuk TWK/TIU" }); continue; }
    if (rawKey) {
      if (!(OPTION_LABELS as readonly string[]).includes(rawKey)) { errors.push({ rowNumber, message: "kunci harus A, B, C, D, atau E" }); continue; }
      if (!options.some((option) => option.option_label === rawKey)) { errors.push({ rowNumber, message: `kunci ${rawKey} tidak memiliki opsi` }); continue; }
      correctOptionLabel = rawKey as OptionLabel;
    }

    const reviewStatusRaw = get("status").toLocaleUpperCase("id-ID") || "BELUM DIVERIFIKASI";
    if (!REVIEW_STATUSES.includes(reviewStatusRaw as ImportReviewStatus)) { errors.push({ rowNumber, message: "status harus BELUM DIVERIFIKASI, PERBAIKI, atau TERVERIFIKASI" }); continue; }
    validRows.push({
      rowNumber,
      sourceFile,
      sourceNumber,
      category,
      subjectCode,
      questionText,
      options,
      correctOptionLabel,
      explanation: get("pembahasan") || null,
      reviewStatus: reviewStatusRaw as ImportReviewStatus,
      reviewNote: get("catatan") || null,
    });
  }
  return { validRows, errors };
}
