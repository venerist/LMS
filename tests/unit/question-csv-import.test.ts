import test from "node:test";
import assert from "node:assert/strict";
import { findQuestionCsvDuplicates, validateQuestionCsv } from "../../src/modules/questions/csv-import";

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
