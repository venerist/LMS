import test from "node:test";
import assert from "node:assert/strict";
import {
  buildImportErrorReportCsv,
  CSV_TEMPLATE_CONTENT,
  findQuestionCsvDuplicates,
  resolveSubjectMappingErrors,
  validateQuestionCsv,
} from "../../src/modules/questions/csv-import";

const headers = "sumber_file,nomor,kategori,soal,opsi_a,opsi_b,opsi_c,opsi_d,opsi_e,kunci,pembahasan,poin_a,poin_b,poin_c,poin_d,poin_e,status,catatan";

test("validates quoted multiline CSV and maps TWK to GENERAL", () => {
  const csv = `${headers}\n"Arsip A.pdf",1,TWK,"Pertanyaan,\nbaris kedua",A,B,C,D,E,B,"Pembahasan",0,5,0,0,0,TERVERIFIKASI,"cek ulang"`;
  const result = validateQuestionCsv(csv);
  assert.equal(result.errors.length, 0);
  assert.equal(result.validRows.length, 1);
  assert.equal(result.validRows[0].subjectCode, "GENERAL");
  assert.equal(result.validRows[0].sourceFile, "Arsip A.pdf");
  assert.match(result.validRows[0].questionText, /baris kedua/);
  assert.equal(result.validRows[0].correctOptionLabel, "B");
  assert.equal(result.validRows[0].reviewStatus, "TERVERIFIKASI");
  assert.equal(result.validRows[0].reviewNote, "cek ulang");
});

test("accepts TKP draft with human-entered partial weights and no single key", () => {
  const result = validateQuestionCsv(`${headers}\n"Arsip B.pdf",8,TKP,Soal TKP,One,Two,Three,Four,Five,,Pembahasan,1,2,,, ,PERBAIKI,Periksa poin D dan E`);
  assert.equal(result.errors.length, 0);
  assert.equal(result.validRows[0].subjectCode, "PRACTICAL");
  assert.equal(result.validRows[0].correctOptionLabel, null);
  assert.deepEqual(result.validRows[0].options.map(option => option.option_weight), [1, 2, null, null, null]);
  assert.equal(result.validRows[0].reviewStatus, "PERBAIKI");
});

test("rejects duplicate options, invalid keys, and unknown categories", () => {
  const csv = [
    headers,
    "a.pdf,1,TWK,Question text,Same,Same,Three,Four,Five,Z,,,,,,,BELUM DIVERIFIKASI,",
    "b.pdf,2,OTHER,Another question,A,B,C,D,E,A,,,,,,,BELUM DIVERIFIKASI,",
  ].join("\n");
  const result = validateQuestionCsv(csv);
  assert.equal(result.validRows.length, 0);
  assert.equal(result.errors.length, 2);
  assert.match(result.errors[0].message, /tidak boleh kembar/);
  assert.match(result.errors[1].message, /kategori tidak dikenal/);
});

test("detects repeated source keys and normalized question text in the same CSV", () => {
  const result = validateQuestionCsv([
    headers,
    "a.pdf,1,TIU,Question text,A,B,C,D,E,A,,,,,,,BELUM DIVERIFIKASI,",
    "a.pdf,1,TIU,Different text,A,B,C,D,E,A,,,,,,,BELUM DIVERIFIKASI,",
    "b.pdf,3,TIU,  QUESTION   TEXT  ,A,B,C,D,E,A,,,,,,,BELUM DIVERIFIKASI,",
  ].join("\n"));
  const duplicates = findQuestionCsvDuplicates(result.validRows);
  assert.equal(result.errors.length, 0);
  assert.equal(duplicates.length, 2);
  assert.match(duplicates[0].reason, /source_file/);
  assert.match(duplicates[1].reason, /teks soal/);
});

test("rejects a malformed quoted row and missing columns", () => {
  assert.equal(validateQuestionCsv(`${headers}\na.pdf,1,TWK,"not closed,A,B,C,D,E,A,,,,,,BELUM DIVERIFIKASI,`).errors.length, 1);
  assert.match(validateQuestionCsv("kategori,soal\nTWK,Soal").errors[0].message, /Kolom wajib/);
});

test("validates standardized CSV template including TKP weighted scoring", () => {
  const result = validateQuestionCsv(CSV_TEMPLATE_CONTENT);
  assert.equal(result.format, "standard");
  assert.equal(result.totalRows, 3);
  assert.equal(result.errors.length, 0);
  assert.equal(result.validRows.length, 3);
  assert.equal(result.validRows[0].subjectCode, "GENERAL");
  assert.equal(result.validRows[0].correctOptionLabel, "B");
  assert.equal(result.validRows[1].subjectCode, "LOGIC");
  assert.equal(result.validRows[2].subjectCode, "PRACTICAL");
  assert.deepEqual(
    result.validRows[2].options.map((o) => o.option_weight),
    [2, 1, 5, 3, 4]
  );
});

test("rejects invalid standard TKP weights, duplicate question_code, and bad correct_answer", () => {
  const stdHeader =
    "question_code,category,subcategory,question_type,question_text,option_a,option_b,option_c,option_d,option_e,correct_answer,explanation,difficulty,status";
  const csv = [
    stdHeader,
    'TWK-10,TWK,Sejarah,TWK,Pertanyaan TWK satu,A1,B1,C1,D1,E1,Z,"Exp",2,DRAFT',
    'TKP-10,TKP,Etika,TKP,Pertanyaan TKP satu,A2,B2,C2,D2,E2,"A:1;B:2;C:6;D:4;E:5","Exp",2,DRAFT',
    'TWK-20,TWK,Sejarah,TWK,Pertanyaan TWK valid,A3,B3,C3,D3,E3,A,"Exp",2,DRAFT',
    'TWK-20,TWK,Sejarah,TWK,Pertanyaan TWK duplikat kode,A4,B4,C4,D4,E4,B,"Exp",2,DRAFT',
  ].join("\n");

  const result = validateQuestionCsv(csv);
  assert.equal(result.format, "standard");
  assert.equal(result.errors.length, 2);
  assert.match(result.errors[0].message, /correct_answer harus/);
  assert.match(result.errors[1].message, /rentang 1–5/);
  assert.equal(result.validRows.length, 2);
  const duplicates = findQuestionCsvDuplicates(result.validRows);
  assert.equal(duplicates.length, 1);
});

test("buildImportErrorReportCsv escapes quotes and commas safely", () => {
  const report = buildImportErrorReportCsv(
    [{ rowNumber: 3, message: 'Bad value, expected "A-E"' }],
    [{ rowNumber: 4, reason: "source_file + nomor berulang dalam CSV" }]
  );
  assert.match(report, /^row_number,type,detail/);
  assert.match(report, /3,error,"Bad value, expected ""A-E"""/);
  assert.match(report, /4,duplicate,source_file \+ nomor berulang dalam CSV/);
});

test("preview validates 91-row CSV across TWK, TIU, and TKP and reports missing LOGIC per row", () => {
  const stdHeader =
    "question_code,category,subcategory,question_type,question_text,option_a,option_b,option_c,option_d,option_e,correct_answer,explanation,difficulty,status";
  const rows: string[] = [stdHeader];

  for (let i = 1; i <= 30; i++) {
    rows.push(
      `TWK-${String(i).padStart(3, "0")},TWK,Pancasila,TWK,"Pertanyaan TWK nomor ${i}",Opsi A${i},Opsi B${i},Opsi C${i},Opsi D${i},Opsi E${i},B,"Pembahasan TWK ${i}",2,DRAFT`
    );
  }
  for (let i = 1; i <= 31; i++) {
    rows.push(
      `TIU-${String(i).padStart(3, "0")},TIU,Silogisme,TIU,"Pertanyaan TIU nomor ${i}",Opsi A${i},Opsi B${i},Opsi C${i},Opsi D${i},Opsi E${i},D,"Pembahasan TIU ${i}",3,DRAFT`
    );
  }
  for (let i = 1; i <= 30; i++) {
    rows.push(
      `TKP-${String(i).padStart(3, "0")},TKP,Pelayanan Publik,TKP,"Pertanyaan TKP nomor ${i}",Opsi A${i},Opsi B${i},Opsi C${i},Opsi D${i},Opsi E${i},"A:1;B:2;C:3;D:4;E:5","Pembahasan TKP ${i}",2,DRAFT`
    );
  }

  const parsed = validateQuestionCsv(rows.join("\n"));
  assert.equal(parsed.totalRows, 91);
  assert.equal(parsed.errors.length, 0);
  assert.equal(parsed.validRows.length, 91);
  assert.equal(findQuestionCsvDuplicates(parsed.validRows).length, 0);

  // Verify exact counts per internal subject mapping & DRAFT status preserved
  assert.equal(parsed.validRows.filter((r) => r.subjectCode === "GENERAL").length, 30);
  assert.equal(parsed.validRows.filter((r) => r.subjectCode === "LOGIC").length, 31);
  assert.equal(parsed.validRows.filter((r) => r.subjectCode === "PRACTICAL").length, 30);
  assert.ok(parsed.validRows.every((r) => r.reviewStatus === "BELUM DIVERIFIKASI"));

  // Missing LOGIC produces 31 specific per-row errors
  const missingLogicErrors = resolveSubjectMappingErrors(parsed.validRows, ["GENERAL", "PRACTICAL"]);
  assert.equal(missingLogicErrors.length, 31);
  assert.match(missingLogicErrors[0].message, /\[TIU-001\].*LOGIC/);

  // With all 3 core subjects seeded, 0 mapping errors remain
  const completeErrors = resolveSubjectMappingErrors(parsed.validRows, [
    "GENERAL",
    "LOGIC",
    "PRACTICAL",
  ]);
  assert.equal(completeErrors.length, 0);
});

test("supports image-based TIU questions without placeholder text and rejects invalid image paths", () => {
  const headerWithImage =
    "question_code,category,subcategory,question_type,question_text,question_image_path,option_a,option_b,option_c,option_d,option_e,correct_answer,explanation,difficulty,status";
  const csv = [
    headerWithImage,
    "TIU-063,TIU,Figural,TIU,,questions/tiu-063.png,,,,,,E,,2,DRAFT",
    "TIU-064,TIU,Figural,TIU,,../etc/passwd.png,,,,,,C,,2,DRAFT",
    "TIU-065,TIU,Figural,TIU,,,,,,,,C,,2,DRAFT",
  ].join("\n");

  const result = validateQuestionCsv(csv);
  assert.equal(result.totalRows, 3);
  assert.equal(result.validRows.length, 1);
  assert.equal(result.validRows[0].questionCode, "TIU-063");
  assert.equal(result.validRows[0].questionText, "");
  assert.equal(result.validRows[0].questionImagePath, "questions/tiu-063.png");
  assert.equal(result.validRows[0].correctOptionLabel, "E");
  assert.equal(result.errors.length, 2);
  assert.match(result.errors[0].message, /question_image_path tidak valid/);
  assert.match(result.errors[1].message, /question_text wajib diisi/);
});
