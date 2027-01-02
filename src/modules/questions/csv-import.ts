import { OPTION_LABELS, type OptionLabel } from "./csv-types";

export type ImportReviewStatus = "BELUM DIVERIFIKASI" | "PERBAIKI" | "TERVERIFIKASI";
export type ImportFormat = "standard" | "legacy";

export interface ParsedCsvRow {
  rowNumber: number;
  sourceFile: string;
  sourceNumber: string;
  questionCode: string;
  category: "TWK" | "TIU" | "TKP";
  subcategory: string | null;
  subjectCode: "GENERAL" | "LOGIC" | "PRACTICAL";
  questionText: string;
  questionImagePath: string | null;
  options: Array<{ option_label: OptionLabel; option_text: string; option_weight: number | null }>;
  correctOptionLabel: OptionLabel | null;
  explanation: string | null;
  difficulty: number | null;
  reviewStatus: ImportReviewStatus;
  reviewNote: string | null;
}

const IMAGE_PATH_PATTERN = /^questions\/[a-zA-Z0-9._-]+\.(jpg|jpeg|png|webp)$/i;

export interface CsvImportValidationResult {
  format: ImportFormat;
  totalRows: number;
  validRows: ParsedCsvRow[];
  errors: Array<{ rowNumber: number; message: string }>;
}

/**
 * Standardized English CSV headers (recommended for new uploads).
 * Optional weight_a..weight_e columns are supported for TKP weighted scoring.
 */
export const STANDARD_CSV_HEADERS = [
  "question_code",
  "category",
  "subcategory",
  "question_type",
  "question_text",
  "option_a",
  "option_b",
  "option_c",
  "option_d",
  "option_e",
  "correct_answer",
  "explanation",
  "difficulty",
  "status",
] as const;

/**
 * Legacy Indonesian CSV headers kept for full backward compatibility.
 */
const LEGACY_REQUIRED_HEADERS = [
  "sumber_file",
  "nomor",
  "kategori",
  "soal",
  "opsi_a",
  "opsi_b",
  "opsi_c",
  "opsi_d",
  "opsi_e",
  "kunci",
  "pembahasan",
  "poin_a",
  "poin_b",
  "poin_c",
  "poin_d",
  "poin_e",
  "status",
  "catatan",
] as const;

const CATEGORY_MAP = { TWK: "GENERAL", TIU: "LOGIC", TKP: "PRACTICAL" } as const;
const REVIEW_STATUSES: readonly ImportReviewStatus[] = [
  "BELUM DIVERIFIKASI",
  "PERBAIKI",
  "TERVERIFIKASI",
];

const STATUS_ALIASES: Record<string, ImportReviewStatus> = {
  "BELUM DIVERIFIKASI": "BELUM DIVERIFIKASI",
  UNVERIFIED: "BELUM DIVERIFIKASI",
  DRAFT: "BELUM DIVERIFIKASI",
  PERBAIKI: "PERBAIKI",
  NEEDS_FIX: "PERBAIKI",
  REVIEW: "PERBAIKI",
  TERVERIFIKASI: "TERVERIFIKASI",
  VERIFIED: "TERVERIFIKASI",
  PUBLISHED: "TERVERIFIKASI",
};

export const CSV_TEMPLATE_CONTENT = [
  STANDARD_CSV_HEADERS.join(","),
  'TWK-001,TWK,Pancasila,TWK,"Pancasila sebagai dasar negara disahkan oleh PPKI pada tanggal...",17 Agustus 1945,18 Agustus 1945,22 Juni 1945,1 Juni 1945,10 November 1945,B,"PPKI mengesahkan UUD 1945 dan Pancasila pada 18 Agustus 1945.",2,DRAFT',
  'TIU-001,TIU,Deret Angka,TIU,"Lanjutkan deret berikut: 2, 4, 8, 16, ...",24,28,30,32,36,D,"Setiap suku dikalikan 2 dari suku sebelumnya.",1,DRAFT',
  'TKP-001,TKP,Pelayanan Publik,TKP,"Ketika warga meminta informasi yang bukan kewenangan Anda, sikap Anda adalah...","Menolak dengan tegas","Mengabaikan permintaan","Mengarahkan ke loket terkait dengan sopan","Menyuruh mencari sendiri","Menjawab seadanya","A:2;B:1;C:5;D:3;E:4","Opsi C menunjukkan empati dan solusi pelayanan terbaik.",2,DRAFT',
].join("\r\n");

function parseCsvRecords(text: string): string[][] {
  const records: string[][] = [];
  let record: string[] = [];
  let field = "";
  let quoted = false;
  let afterQuote = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
        afterQuote = true;
      } else {
        field += char;
      }
      continue;
    }

    if (afterQuote && char !== "," && char !== "\r" && char !== "\n" && !/\s/.test(char)) {
      throw new Error("Karakter setelah kutip penutup CSV tidak valid");
    }

    if (char === '"') {
      if (field.length === 0 && !afterQuote) quoted = true;
      else throw new Error("Kutip CSV muncul di posisi yang tidak valid");
    } else if (char === ",") {
      record.push(field.trim());
      field = "";
      afterQuote = false;
    } else if (char === "\r" || char === "\n") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      record.push(field.trim());
      if (record.some((value) => value.length > 0)) records.push(record);
      record = [];
      field = "";
      afterQuote = false;
    } else {
      field += char;
      afterQuote = false;
    }
  }

  if (quoted) throw new Error("Kutip CSV tidak ditutup");
  if (field.length > 0 || record.length > 0) {
    record.push(field.trim());
    records.push(record);
  }
  return records;
}

export function normalizeQuestionText(text: string) {
  return text.trim().toLocaleLowerCase("id-ID").replace(/\s+/g, " ");
}

/**
 * Parses weighted TKP scoring expressions like "A:2;B:1;C:5;D:3;E:4" or "A=2,B=1,..."
 */
function parseTkpWeightMap(raw: string): Map<OptionLabel, number> | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  if (!/[=:]/.test(cleaned)) return null;

  const map = new Map<OptionLabel, number>();
  const parts = cleaned.split(/[;|]/).map((p) => p.trim()).filter(Boolean);
  for (const part of parts) {
    const match = /^([A-Ea-e])\s*[:=]\s*(\d+(?:\.\d+)?)$/.exec(part);
    if (!match) return null;
    const label = match[1].toUpperCase() as OptionLabel;
    const weight = Number(match[2]);
    if (!Number.isFinite(weight) || weight < 0 || weight > 1000) return null;
    if (map.has(label)) return null;
    map.set(label, weight);
  }
  return map.size > 0 ? map : null;
}

export function findQuestionCsvDuplicates(rows: ParsedCsvRow[]) {
  const sourceKeys = new Set<string>();
  const questionTexts = new Set<string>();
  const duplicates: Array<{ rowNumber: number; reason: string }> = [];

  for (const row of rows) {
    const sourceKey = `${row.sourceFile.toLocaleLowerCase("id-ID")}\u0000${row.sourceNumber.toLocaleLowerCase("id-ID")}`;
    const questionKey = normalizeQuestionText(row.questionText);
    if (sourceKeys.has(sourceKey)) {
      duplicates.push({
        rowNumber: row.rowNumber,
        reason: "source_file + nomor berulang dalam CSV",
      });
      continue;
    }
    if (questionKey && questionTexts.has(questionKey)) {
      duplicates.push({ rowNumber: row.rowNumber, reason: "teks soal berulang dalam CSV" });
      continue;
    }
    sourceKeys.add(sourceKey);
    if (questionKey) questionTexts.add(questionKey);
  }

  return duplicates;
}

function validateStandardCsv(
  records: string[][],
  headers: string[]
): CsvImportValidationResult {
  const missing = STANDARD_CSV_HEADERS.filter((header) => !headers.includes(header));
  if (missing.length > 0) {
    return {
      format: "standard",
      totalRows: Math.max(0, records.length - 1),
      validRows: [],
      errors: [{ rowNumber: 1, message: `Kolom wajib tidak ada: ${missing.join(", ")}` }],
    };
  }
  if (new Set(headers).size !== headers.length) {
    return {
      format: "standard",
      totalRows: Math.max(0, records.length - 1),
      validRows: [],
      errors: [{ rowNumber: 1, message: "Nama kolom CSV duplikat" }],
    };
  }

  const indexes = new Map(headers.map((header, index) => [header, index]));
  const validRows: ParsedCsvRow[] = [];
  const errors: Array<{ rowNumber: number; message: string }> = [];

  for (let index = 1; index < records.length; index++) {
    const rowNumber = index + 1;
    const values = records[index];
    if (values.length !== headers.length) {
      errors.push({ rowNumber, message: "Jumlah kolom baris tidak sesuai header" });
      continue;
    }

    const get = (name: string) => {
      const col = indexes.get(name);
      return col !== undefined ? (values[col]?.trim() ?? "") : "";
    };

    const questionCode = get("question_code");
    const rawType = (get("question_type") || get("category")).toLocaleUpperCase("id-ID");
    const category = rawType as keyof typeof CATEGORY_MAP;
    const subcategory = get("subcategory") || null;
    const questionText = get("question_text");
    const rawImagePath = get("question_image_path");

    let questionImagePath: string | null = null;
    if (rawImagePath) {
      if (!IMAGE_PATH_PATTERN.test(rawImagePath)) {
        errors.push({
          rowNumber,
          message: `question_image_path tidak valid: "${rawImagePath}" (harus berbentuk questions/<nama-file>.png|jpg|webp)`,
        });
        continue;
      }
      questionImagePath = rawImagePath;
    }

    if (!questionCode) {
      errors.push({ rowNumber, message: "question_code wajib diisi" });
      continue;
    }
    if (!questionText && !questionImagePath) {
      errors.push({
        rowNumber,
        message: "question_text wajib diisi (atau sertakan question_image_path yang valid untuk soal berbasis gambar)",
      });
      continue;
    }
    if (!CATEGORY_MAP[category]) {
      errors.push({
        rowNumber,
        message: `question_type/category tidak dikenal: ${rawType} (harus TWK, TIU, atau TKP)`,
      });
      continue;
    }

    const subjectCode = CATEGORY_MAP[category];
    const rawCorrect = get("correct_answer");
    const tkpMap = subjectCode === "PRACTICAL" ? parseTkpWeightMap(rawCorrect) : null;

    const options: ParsedCsvRow["options"] = [];
    let badOption = false;
    for (const label of OPTION_LABELS) {
      const optionText = get(`option_${label.toLowerCase()}`);
      if (!optionText && !questionImagePath) {
        errors.push({ rowNumber, message: `option_${label.toLowerCase()} wajib diisi` });
        badOption = true;
        break;
      }

      const explicitWeightRaw = get(`weight_${label.toLowerCase()}`);
      let optionWeight: number | null = null;
      if (explicitWeightRaw) {
        const parsedWeight = Number(explicitWeightRaw);
        if (!Number.isFinite(parsedWeight) || parsedWeight < 0 || parsedWeight > 1000) {
          errors.push({
            rowNumber,
            message: `weight_${label.toLowerCase()} harus berupa angka 0–1000`,
          });
          badOption = true;
          break;
        }
        optionWeight = parsedWeight;
      } else if (tkpMap) {
        optionWeight = tkpMap.get(label) ?? null;
      }

      options.push({ option_label: label, option_text: optionText, option_weight: optionWeight });
    }
    if (badOption) continue;

    const nonEmptyOptions = options
      .map((option) => normalizeQuestionText(option.option_text))
      .filter((t) => t.length > 0);
    if (nonEmptyOptions.length > 0 && new Set(nonEmptyOptions).size !== nonEmptyOptions.length) {
      errors.push({ rowNumber, message: "Opsi dalam satu soal tidak boleh kembar" });
      continue;
    }

    let correctOptionLabel: OptionLabel | null = null;
    if (subjectCode === "PRACTICAL") {
      if (rawCorrect && !tkpMap) {
        errors.push({
          rowNumber,
          message:
            'Format bobot TKP di correct_answer tidak valid (gunakan contoh "A:2;B:1;C:5;D:3;E:4" atau kolom weight_a..weight_e)',
        });
        continue;
      }
      const anyWeight = options.some((o) => o.option_weight !== null);
      if (anyWeight && options.some((o) => o.option_weight === null)) {
        errors.push({
          rowNumber,
          message: "Bobot TKP harus lengkap untuk kelima opsi A–E jika diisi",
        });
        continue;
      }
      if (anyWeight && options.some((o) => o.option_weight! < 1 || o.option_weight! > 5)) {
        errors.push({
          rowNumber,
          message: "Bobot TKP harus berada di rentang 1–5",
        });
        continue;
      }
    } else {
      const upperKey = rawCorrect.toUpperCase();
      if (!upperKey) {
        errors.push({ rowNumber, message: "correct_answer wajib diisi untuk TWK/TIU" });
        continue;
      }
      if (!(OPTION_LABELS as readonly string[]).includes(upperKey)) {
        errors.push({ rowNumber, message: "correct_answer harus A, B, C, D, atau E" });
        continue;
      }
      correctOptionLabel = upperKey as OptionLabel;
    }

    const difficultyRaw = get("difficulty");
    let difficulty: number | null = null;
    if (difficultyRaw) {
      const parsedDifficulty = Number(difficultyRaw);
      if (!Number.isInteger(parsedDifficulty) || parsedDifficulty < 1 || parsedDifficulty > 5) {
        errors.push({ rowNumber, message: "difficulty harus bilangan bulat 1–5" });
        continue;
      }
      difficulty = parsedDifficulty;
    }

    const statusKey = (get("status") || "DRAFT").toLocaleUpperCase("id-ID");
    const reviewStatus = STATUS_ALIASES[statusKey];
    if (!reviewStatus) {
      errors.push({
        rowNumber,
        message: `status tidak valid: ${get("status")} (gunakan DRAFT, VERIFIED, atau BELUM DIVERIFIKASI/PERBAIKI/TERVERIFIKASI)`,
      });
      continue;
    }

    validRows.push({
      rowNumber,
      sourceFile: get("source_file") || "CSV_IMPORT",
      sourceNumber: questionCode,
      questionCode,
      category,
      subcategory,
      subjectCode,
      questionText,
      questionImagePath,
      options,
      correctOptionLabel,
      explanation: get("explanation") || null,
      difficulty,
      reviewStatus,
      reviewNote: subcategory ? `Subcategory: ${subcategory}` : null,
    });
  }

  return {
    format: "standard",
    totalRows: Math.max(0, records.length - 1),
    validRows,
    errors,
  };
}

function validateLegacyCsv(
  records: string[][],
  headers: string[]
): CsvImportValidationResult {
  const missing = LEGACY_REQUIRED_HEADERS.filter((header) => !headers.includes(header));
  if (missing.length) {
    return {
      format: "legacy",
      totalRows: Math.max(0, records.length - 1),
      validRows: [],
      errors: [{ rowNumber: 1, message: `Kolom wajib tidak ada: ${missing.join(", ")}` }],
    };
  }
  if (new Set(headers).size !== headers.length) {
    return {
      format: "legacy",
      totalRows: Math.max(0, records.length - 1),
      validRows: [],
      errors: [{ rowNumber: 1, message: "Nama kolom CSV duplikat" }],
    };
  }

  const indexes = new Map(headers.map((header, index) => [header, index]));
  const validRows: ParsedCsvRow[] = [];
  const errors: Array<{ rowNumber: number; message: string }> = [];

  for (let index = 1; index < records.length; index++) {
    const rowNumber = index + 1;
    const values = records[index];
    const get = (name: string) => values[indexes.get(name)!]?.trim() ?? "";
    if (values.length !== headers.length) {
      errors.push({ rowNumber, message: "Jumlah kolom baris tidak sesuai header" });
      continue;
    }
    const sourceFile = get("sumber_file").trim();
    const sourceNumber = get("nomor").trim();
    const category = get("kategori").toLocaleUpperCase("id-ID") as keyof typeof CATEGORY_MAP;
    const questionText = get("soal");
    if (!sourceFile || !sourceNumber || !questionText) {
      errors.push({ rowNumber, message: "sumber_file, nomor, dan soal wajib diisi" });
      continue;
    }
    if (!CATEGORY_MAP[category]) {
      errors.push({ rowNumber, message: `kategori tidak dikenal: ${get("kategori")}` });
      continue;
    }

    const options: ParsedCsvRow["options"] = [];
    let badOption = false;
    for (const label of OPTION_LABELS) {
      const optionText = get(`opsi_${label.toLowerCase()}`);
      const weightText = get(`poin_${label.toLowerCase()}`);
      if (!optionText) {
        errors.push({ rowNumber, message: `opsi_${label.toLowerCase()} wajib diisi` });
        badOption = true;
        break;
      }
      let optionWeight: number | null = null;
      if (weightText) {
        optionWeight = Number(weightText);
        if (!Number.isFinite(optionWeight) || optionWeight < 0 || optionWeight > 1000) {
          errors.push({
            rowNumber,
            message: `poin_${label.toLowerCase()} harus berupa angka 0–1000`,
          });
          badOption = true;
          break;
        }
      }
      options.push({ option_label: label, option_text: optionText, option_weight: optionWeight });
    }
    if (badOption) continue;

    const normalizedOptions = options.map((option) => normalizeQuestionText(option.option_text));
    if (new Set(normalizedOptions).size !== normalizedOptions.length) {
      errors.push({ rowNumber, message: "Opsi dalam satu soal tidak boleh kembar" });
      continue;
    }

    const subjectCode = CATEGORY_MAP[category];
    const rawKey = get("kunci").toUpperCase();
    let correctOptionLabel: OptionLabel | null = null;
    if (subjectCode !== "PRACTICAL" && !rawKey) {
      errors.push({ rowNumber, message: "kunci wajib diisi untuk TWK/TIU" });
      continue;
    }
    if (rawKey) {
      if (!(OPTION_LABELS as readonly string[]).includes(rawKey)) {
        errors.push({ rowNumber, message: "kunci harus A, B, C, D, atau E" });
        continue;
      }
      if (!options.some((option) => option.option_label === rawKey)) {
        errors.push({ rowNumber, message: `kunci ${rawKey} tidak memiliki opsi` });
        continue;
      }
      correctOptionLabel = rawKey as OptionLabel;
    }

    const reviewStatusRaw = get("status").toLocaleUpperCase("id-ID") || "BELUM DIVERIFIKASI";
    if (!REVIEW_STATUSES.includes(reviewStatusRaw as ImportReviewStatus)) {
      errors.push({
        rowNumber,
        message: "status harus BELUM DIVERIFIKASI, PERBAIKI, atau TERVERIFIKASI",
      });
      continue;
    }

    validRows.push({
      rowNumber,
      sourceFile,
      sourceNumber,
      questionCode: `${sourceFile}#${sourceNumber}`,
      category,
      subcategory: null,
      subjectCode,
      questionText,
      questionImagePath: null,
      options,
      correctOptionLabel,
      explanation: get("pembahasan") || null,
      difficulty: null,
      reviewStatus: reviewStatusRaw as ImportReviewStatus,
      reviewNote: get("catatan") || null,
    });
  }

  return {
    format: "legacy",
    totalRows: Math.max(0, records.length - 1),
    validRows,
    errors,
  };
}

export function validateQuestionCsv(csvText: string): CsvImportValidationResult {
  let records: string[][];
  try {
    records = parseCsvRecords(csvText.replace(/^\uFEFF/, ""));
  } catch (error) {
    return {
      format: "standard",
      totalRows: 0,
      validRows: [],
      errors: [
        { rowNumber: 1, message: error instanceof Error ? error.message : "CSV tidak valid" },
      ],
    };
  }

  if (records.length < 2) {
    return {
      format: "standard",
      totalRows: 0,
      validRows: [],
      errors: [
        { rowNumber: 1, message: "CSV harus berisi header dan minimal satu baris soal" },
      ],
    };
  }

  const headers = records[0].map((header) => header.trim().toLocaleLowerCase("id-ID"));
  const isStandardFormat =
    headers.includes("question_code") ||
    headers.includes("question_text") ||
    headers.includes("question_type");

  return isStandardFormat
    ? validateStandardCsv(records, headers)
    : validateLegacyCsv(records, headers);
}

/**
 * Validates that every parsed CSV row maps to an existing internal subject code
 * in `public.subjects` (TWK -> GENERAL, TIU -> LOGIC, TKP -> PRACTICAL).
 * Returns specific per-row errors without skipping or loosening validation.
 */
export function resolveSubjectMappingErrors(
  rows: ParsedCsvRow[],
  availableSubjectCodes: Iterable<string>
): Array<{ rowNumber: number; message: string }> {
  const normalized = new Set<string>();
  for (const code of availableSubjectCodes) {
    const trimmed = code.trim().toUpperCase();
    if (trimmed) normalized.add(trimmed);
  }

  const errors: Array<{ rowNumber: number; message: string }> = [];
  for (const row of rows) {
    const requiredCode = row.subjectCode.trim().toUpperCase();
    if (!normalized.has(requiredCode)) {
      errors.push({
        rowNumber: row.rowNumber,
        message: `[${row.questionCode}] Kategori ${row.category} belum tersedia di tabel subjects (butuh subject "${requiredCode}"). Jalankan migrasi 20261231012000_seed_core_subjects.sql atau klik "Siapkan TWK/TIU/TKP".`,
      });
    }
  }
  return errors;
}

/**
 * Generates an RFC-4180 escaped CSV error report for download.
 */
export function buildImportErrorReportCsv(
  errors: Array<{ rowNumber?: number; message: string }>,
  duplicates: Array<{ rowNumber?: number; reason: string }>
): string {
  const escapeCell = (value: string) => {
    if (/[",\r\n]/.test(value)) {
      return `"${value.replace(/"/g, '""')}"`;
    }
    return value;
  };

  const lines = ["row_number,type,detail"];
  for (const err of errors) {
    lines.push(`${err.rowNumber ?? ""},error,${escapeCell(err.message)}`);
  }
  for (const dup of duplicates) {
    lines.push(`${dup.rowNumber ?? ""},duplicate,${escapeCell(dup.reason)}`);
  }
  return lines.join("\r\n");
}
