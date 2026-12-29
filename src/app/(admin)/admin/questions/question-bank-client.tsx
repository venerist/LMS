"use client";

import { type FormEvent, useEffect, useState } from "react";

type Subject = { id: string; code: string; name: string };
type Topic = { id: string; subject_id: string; name: string; slug: string };
type Question = {
  id: string; subject_id: string; question_text: string; difficulty: number | null;
  points: number; status: "draft" | "published" | "archived"; review_status: "BELUM DIVERIFIKASI" | "PERBAIKI" | "TERVERIFIKASI";
};
type Preview = {
  validCount: number; rejectedCount: number; duplicateCount: number;
  errors: Array<{ rowNumber: number; message: string }>;
  duplicates: Array<{ rowNumber: number; reason: string }>;
  preview: Array<{ rowNumber: number; sourceFile: string; sourceNumber: string; category: string; questionText: string; correctOptionLabel: string | null; reviewStatus: string; reviewNote: string | null }>;
  importedIds: string[];
};
const blankOptions = ["", "", "", "", ""];

export default function QuestionBankClient({ initialSubjects, initialQuestions }: { initialSubjects: Subject[]; initialQuestions: Question[] }) {
  const [subjects, setSubjects] = useState(initialSubjects);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [questions, setQuestions] = useState(initialQuestions);
  const [subjectId, setSubjectId] = useState(initialSubjects[0]?.id ?? "");
  const [topicId, setTopicId] = useState("");
  const [topicName, setTopicName] = useState("");
  const [topicSlug, setTopicSlug] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [questionText, setQuestionText] = useState("");
  const [questionImagePath, setQuestionImagePath] = useState<string | null>(null);
  const [options, setOptions] = useState(blankOptions);
  const [optionWeights, setOptionWeights] = useState(blankOptions);
  const [correct, setCorrect] = useState("A");
  const [explanation, setExplanation] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [points, setPoints] = useState("5");
  const [status, setStatus] = useState<Question["status"]>("draft");
  const [reviewStatus, setReviewStatus] = useState<Question["review_status"]>("BELUM DIVERIFIKASI");
  const [reviewNote, setReviewNote] = useState("");
  const [csv, setCsv] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function request(path: string, init?: RequestInit) {
    const response = await fetch(path, { ...init, headers: { "content-type": "application/json" } });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error ?? "Permintaan gagal");
    return body;
  }

  useEffect(() => {
    if (!subjectId) { setTopics([]); return; }
    void request(`/api/admin/topics?subjectId=${encodeURIComponent(subjectId)}`)
      .then(result => setTopics(result.topics))
      .catch(error => setMessage(error instanceof Error ? error.message : "Gagal memuat topik"));
  }, [subjectId]);

  function resetQuestion() {
    setEditingId(null); setQuestionText(""); setOptions(blankOptions); setOptionWeights(blankOptions); setCorrect("A"); setTopicId("");
    setQuestionImagePath(null); setExplanation(""); setDifficulty(""); setPoints("5"); setStatus("draft"); setReviewStatus("BELUM DIVERIFIKASI"); setReviewNote("");
  }

  async function editQuestion(id: string) {
    setBusy(true); setMessage("");
    try {
      const { question } = await request(`/api/admin/questions/${id}`);
      setEditingId(id); setSubjectId(question.subject_id); setTopicId(question.topic_id ?? ""); setQuestionText(question.question_text);
      setReviewStatus(question.review_status); setReviewNote(question.review_note ?? "");
      setQuestionImagePath(question.question_image_path ?? null);
      const nextOptions = [...blankOptions];
      const nextWeights = [...blankOptions];
      for (const option of question.options as Array<{ option_label: string; option_text: string; option_weight: number | null }>) {
        const optionIndex = option.option_label.charCodeAt(0) - 65;
        if (optionIndex < 0 || optionIndex >= nextOptions.length) continue;
        nextOptions[optionIndex] = option.option_text;
        nextWeights[optionIndex] = option.option_weight?.toString() ?? "";
      }
      setOptions(nextOptions); setOptionWeights(nextWeights); setCorrect(question.correct_option_label ?? (subjects.find(subject => subject.id === question.subject_id)?.code === "PRACTICAL" ? "" : "A"));
      setExplanation(question.explanation ?? ""); setDifficulty(question.difficulty?.toString() ?? "");
      setPoints(question.points.toString()); setStatus(question.status);
      document.getElementById("question-form")?.scrollIntoView({ behavior: "smooth" });
    } catch (error) { setMessage(error instanceof Error ? error.message : "Gagal membuka soal"); }
    finally { setBusy(false); }
  }

  async function saveQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    const preparedOptions = options.map((text, index) => ({ option_label: String.fromCharCode(65 + index), option_text: text.trim(), option_weight: optionWeights[index] ? Number(optionWeights[index]) : null })).filter((option) => option.option_text);
    try {
      const payload = { subject_id: subjectId, topic_id: topicId || null, question_text: questionText, question_image_path: questionImagePath, options: preparedOptions, correct_option_label: correct || null, explanation: explanation || null, difficulty: difficulty ? Number(difficulty) : null, points: Number(points), status, review_status: reviewStatus, review_note: reviewNote || null };
      const url = editingId ? `/api/admin/questions/${editingId}` : "/api/admin/questions";
      await request(url, { method: editingId ? "PUT" : "POST", body: JSON.stringify(payload) });
      const result = await request("/api/admin/questions?page=1&pageSize=50");
      setQuestions(result.items); resetQuestion(); setMessage("Soal tersimpan.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Gagal menyimpan soal"); }
    finally { setBusy(false); }
  }

  async function createSubject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      const { subject } = await request("/api/admin/subjects", { method: "POST", body: JSON.stringify({ code: form.get("code"), name: form.get("name") }) });
      const next = [...subjects, subject]; setSubjects(next); setSubjectId(subject.id); formElement.reset(); setMessage("Kategori dibuat.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Gagal membuat kategori"); }
    finally { setBusy(false); }
  }

  async function createMappedCategories() {
    const mappings = [{ code: "GENERAL", name: "TWK" }, { code: "LOGIC", name: "TIU" }, { code: "PRACTICAL", name: "TKP" }];
    const missing = mappings.filter(mapping => !subjects.some(subject => subject.code === mapping.code));
    if (!missing.length) { setMessage("Kategori mapping sudah lengkap."); return; }
    setBusy(true); setMessage("");
    try {
      const created = [];
      for (const mapping of missing) {
        const { subject } = await request("/api/admin/subjects", { method: "POST", body: JSON.stringify(mapping) });
        created.push(subject);
      }
      const next = [...subjects, ...created]; setSubjects(next); setSubjectId(current => current || next[0]?.id || "");
      setMessage("Kategori mapping TWK/TIU/TKP disiapkan.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Gagal menyiapkan kategori mapping"); }
    finally { setBusy(false); }
  }

  async function createTopic(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      await request("/api/admin/topics", { method: "POST", body: JSON.stringify({ subject_id: subjectId, name: topicName, slug: topicSlug }) });
      const result = await request(`/api/admin/topics?subjectId=${encodeURIComponent(subjectId)}`); setTopics(result.topics);
      setTopicName(""); setTopicSlug(""); setMessage("Topik dibuat.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Gagal membuat topik"); }
    finally { setBusy(false); }
  }

  async function inspectCsv(dryRun: boolean) {
    setBusy(true); setMessage("");
    try {
      const result = await request("/api/admin/questions/import", { method: "POST", body: JSON.stringify({ csv, dryRun }) });
      setPreview(result); setMessage(dryRun ? "Pratinjau siap. Tinjau soal valid, ditolak, dan duplikat sebelum mengonfirmasi impor." : `Impor selesai: ${result.importedIds.length} soal dibuat.`);
      if (!dryRun && result.importedIds.length) {
        const refreshed = await request("/api/admin/questions?page=1&pageSize=50"); setQuestions(refreshed.items);
      }
    } catch (error) { setMessage(error instanceof Error ? error.message : "Impor gagal"); }
    finally { setBusy(false); }
  }

  async function uploadQuestionImage(file: File | undefined) {
    if (!file) return;
    setBusy(true); setMessage("");
    try {
      const data = new FormData(); data.set("file", file);
      const response = await fetch("/api/admin/question-images", { method: "POST", body: data });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error ?? "Unggah gambar gagal");
      setQuestionImagePath(body.path); setMessage("Gambar tersimpan. Simpan soal untuk menerapkan gambar.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unggah gambar gagal"); }
    finally { setBusy(false); }
  }

  async function archiveQuestion(question: Question) {
    if (!window.confirm("Arsipkan soal ini? Soal arsip tidak tersedia untuk paket baru.")) return;
    setBusy(true); setMessage("");
    try {
      await request(`/api/admin/questions/${question.id}`, { method: "PUT", body: JSON.stringify({ status: "archived" }) });
      const result = await request("/api/admin/questions?page=1&pageSize=50"); setQuestions(result.items);
      setMessage("Soal diarsipkan.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Gagal mengarsipkan soal"); }
    finally { setBusy(false); }
  }

  async function editSubject(subject: Subject) {
    const name = window.prompt("Nama kategori", subject.name);
    if (name === null || !name.trim()) return;
    const code = window.prompt("Kode kategori", subject.code);
    if (code === null || !code.trim()) return;
    setBusy(true); setMessage("");
    try {
      const { subject: updated } = await request(`/api/admin/subjects/${subject.id}`, { method: "PUT", body: JSON.stringify({ name, code }) });
      setSubjects(current => current.map(item => item.id === updated.id ? updated : item)); setMessage("Kategori diperbarui.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Gagal memperbarui kategori"); }
    finally { setBusy(false); }
  }

  async function removeSubject(subject: Subject) {
    if (!window.confirm(`Hapus kategori ${subject.code}? Kategori yang dipakai soal tidak bisa dihapus.`)) return;
    setBusy(true); setMessage("");
    try {
      await request(`/api/admin/subjects/${subject.id}`, { method: "DELETE" });
      const next = subjects.filter(item => item.id !== subject.id); setSubjects(next);
      if (subjectId === subject.id) setSubjectId(next[0]?.id ?? "");
      setMessage("Kategori dihapus.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Gagal menghapus kategori"); }
    finally { setBusy(false); }
  }

  async function editTopic(topic: Topic) {
    const name = window.prompt("Nama topik", topic.name);
    if (name === null || !name.trim()) return;
    const slug = window.prompt("Slug topik", topic.slug);
    if (slug === null || !slug.trim()) return;
    setBusy(true); setMessage("");
    try {
      await request(`/api/admin/topics/${topic.id}`, { method: "PUT", body: JSON.stringify({ subject_id: topic.subject_id, name, slug }) });
      const result = await request(`/api/admin/topics?subjectId=${encodeURIComponent(subjectId)}`); setTopics(result.topics); setMessage("Topik diperbarui.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Gagal memperbarui topik"); }
    finally { setBusy(false); }
  }

  async function removeTopic(topic: Topic) {
    if (!window.confirm(`Hapus topik ${topic.name}? Topik yang dipakai soal tidak bisa dihapus.`)) return;
    setBusy(true); setMessage("");
    try {
      await request(`/api/admin/topics/${topic.id}`, { method: "DELETE" }); setTopics(current => current.filter(item => item.id !== topic.id)); setMessage("Topik dihapus.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Gagal menghapus topik"); }
    finally { setBusy(false); }
  }

  return <div className="mt-8 space-y-8">
    {message && <p role="status" className="rounded-lg border bg-white p-3 text-sm">{message}</p>}
    <section className="grid gap-6 lg:grid-cols-2">
      <form onSubmit={createSubject} className="rounded-2xl border bg-white p-5">
        <h2 className="text-lg font-semibold">Tambah kategori</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2"><input name="code" required minLength={2} maxLength={32} placeholder="Kode, contoh BIO" className="rounded-lg border p-2" /><input name="name" required minLength={2} maxLength={120} placeholder="Nama kategori" className="rounded-lg border p-2" /></div>
        <button disabled={busy} className="mt-3 rounded-lg bg-slate-900 px-4 py-2 text-sm text-white">Tambah kategori</button>
        {!subjects.some(subject => subject.code === "GENERAL") || !subjects.some(subject => subject.code === "LOGIC") || !subjects.some(subject => subject.code === "PRACTICAL") ? <button type="button" disabled={busy} onClick={() => void createMappedCategories()} className="ml-2 rounded-lg border px-4 py-2 text-sm">Siapkan TWK/TIU/TKP</button> : null}
        <ul className="mt-4 divide-y">{subjects.map(subject => <li key={subject.id} className="flex items-center justify-between gap-3 py-2 text-sm"><span>{subject.code} — {subject.name}</span><span className="space-x-3"><button type="button" disabled={busy} onClick={() => void editSubject(subject)} className="text-blue-700 underline">Edit</button><button type="button" disabled={busy} onClick={() => void removeSubject(subject)} className="text-red-700 underline">Hapus</button></span></li>)}</ul>
      </form>
      <form onSubmit={createTopic} className="rounded-2xl border bg-white p-5">
        <h2 className="text-lg font-semibold">Tambah topik</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3"><select required value={subjectId} onChange={e => setSubjectId(e.target.value)} className="rounded-lg border p-2">{subjects.map(subject => <option key={subject.id} value={subject.id}>{subject.code}</option>)}</select><input required value={topicName} onChange={e => setTopicName(e.target.value)} placeholder="Nama topik" className="rounded-lg border p-2" /><input required value={topicSlug} onChange={e => setTopicSlug(e.target.value)} placeholder="slug-topik" className="rounded-lg border p-2" /></div>
        <button disabled={busy || !subjects.length} className="mt-3 rounded-lg bg-slate-900 px-4 py-2 text-sm text-white">Tambah topik</button>
        <ul className="mt-4 divide-y">{topics.map(topic => <li key={topic.id} className="flex items-center justify-between gap-3 py-2 text-sm"><span>{topic.name} <span className="text-slate-500">({topic.slug})</span></span><span className="space-x-3"><button type="button" disabled={busy} onClick={() => void editTopic(topic)} className="text-blue-700 underline">Edit</button><button type="button" disabled={busy} onClick={() => void removeTopic(topic)} className="text-red-700 underline">Hapus</button></span></li>)}</ul>
      </form>
    </section>

    <form id="question-form" onSubmit={saveQuestion} className="rounded-2xl border bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">{editingId ? "Edit soal" : "Buat soal"}</h2>{editingId && <button type="button" onClick={resetQuestion} className="text-sm text-blue-700 underline">Batal edit</button>}</div>
      <div className="mt-4 grid gap-3 sm:grid-cols-4">
        <select required value={subjectId} onChange={e => { setSubjectId(e.target.value); setTopicId(""); setCorrect(subjects.find(subject => subject.id === e.target.value)?.code === "PRACTICAL" ? "" : "A"); }} className="rounded-lg border p-2">{subjects.map(subject => <option key={subject.id} value={subject.id}>{subject.code} — {subject.name}</option>)}</select>
        <select value={topicId} onChange={e => setTopicId(e.target.value)} className="rounded-lg border p-2"><option value="">Tanpa topik</option>{topics.map(topic => <option key={topic.id} value={topic.id}>{topic.name}</option>)}</select>
        <select value={difficulty} onChange={e => setDifficulty(e.target.value)} className="rounded-lg border p-2"><option value="">Kesulitan</option>{[1,2,3,4,5].map(n => <option key={n} value={n}>{n}</option>)}</select>
        <input type="number" min="0" max="1000" step="0.01" required value={points} onChange={e => setPoints(e.target.value)} className="rounded-lg border p-2" aria-label="Poin" />
      </div>
      <textarea required minLength={5} maxLength={10000} value={questionText} onChange={e => setQuestionText(e.target.value)} placeholder="Teks pertanyaan" className="mt-3 min-h-28 w-full rounded-lg border p-3" />
      <label className="mt-3 block text-sm">Gambar soal (JPG, PNG, WebP; maks 5 MB)<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e => void uploadQuestionImage(e.target.files?.[0])} className="mt-1 block w-full rounded-lg border p-2" /></label>
      {questionImagePath && <p className="mt-1 break-all text-xs text-slate-500">Gambar terpasang: {questionImagePath}</p>}
      <div className="mt-3 grid gap-3 sm:grid-cols-2">{options.map((value, index) => <div key={index} className="flex items-center gap-2"><label className="flex min-w-0 flex-1 items-center gap-2"><span className="w-5 font-semibold">{String.fromCharCode(65 + index)}</span><input value={value} onChange={e => setOptions(current => current.map((text, i) => i === index ? e.target.value : text))} placeholder={`Opsi ${String.fromCharCode(65 + index)}${index < 2 ? " (wajib)" : " (opsional)"}`} className="min-w-0 flex-1 rounded-lg border p-2" /></label><input type="number" min="0" max="1000" step="0.01" value={optionWeights[index]} onChange={e => setOptionWeights(current => current.map((weight, i) => i === index ? e.target.value : weight))} aria-label={`Bobot opsi ${String.fromCharCode(65 + index)}`} placeholder="Bobot" className="w-20 rounded-lg border p-2" /></div>)}</div>
      <div className="mt-3 grid gap-3 sm:grid-cols-3"><label className="text-sm">{subjects.find(subject => subject.id === subjectId)?.code === "PRACTICAL" ? "Kunci opsional (TKP)" : "Jawaban benar"}<select required={subjects.find(subject => subject.id === subjectId)?.code !== "PRACTICAL"} value={correct} onChange={e => setCorrect(e.target.value)} className="mt-1 block w-full rounded-lg border p-2">{subjects.find(subject => subject.id === subjectId)?.code === "PRACTICAL" && <option value="">Tidak ada kunci tunggal</option>}{options.map((value, index) => value.trim() && <option key={index} value={String.fromCharCode(65 + index)}>{String.fromCharCode(65 + index)}</option>)}</select></label><select value={status} onChange={e => setStatus(e.target.value as Question["status"])} className="rounded-lg border p-2"><option value="draft">Draft</option><option value="published">Terbitkan</option><option value="archived">Arsip</option></select><textarea value={explanation} onChange={e => setExplanation(e.target.value)} placeholder="Pembahasan (opsional)" className="min-h-12 rounded-lg border p-2" /></div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="text-sm">Status review manusia<select value={reviewStatus} onChange={e => setReviewStatus(e.target.value as Question["review_status"])} className="mt-1 block w-full rounded-lg border p-2"><option value="BELUM DIVERIFIKASI">Belum diverifikasi</option><option value="PERBAIKI">Perbaiki</option><option value="TERVERIFIKASI">Terverifikasi</option></select></label><textarea value={reviewNote} onChange={e => setReviewNote(e.target.value)} placeholder="Catatan reviewer / usulan koreksi" className="min-h-12 rounded-lg border p-2" /></div>
      <button disabled={busy || !subjects.length} className="mt-4 rounded-lg bg-blue-700 px-5 py-2 font-semibold text-white">{busy ? "Menyimpan…" : "Simpan soal"}</button>
    </form>

    <section className="rounded-2xl border bg-white p-5">
      <h2 className="text-lg font-semibold">Impor CSV dengan pratinjau</h2>
      <p className="mt-1 text-sm text-slate-600">Header UTF-8: sumber_file, nomor, kategori (TWK/TIU/TKP), soal, opsi_a–opsi_e, kunci, pembahasan, poin_a–poin_e, status, catatan. TKP tanpa kunci tunggal; poin kosong masih draft dan wajib lengkap saat publish.</p>
      <textarea value={csv} onChange={e => { setCsv(e.target.value); setPreview(null); }} placeholder="sumber_file,nomor,kategori,soal,opsi_a,opsi_b,opsi_c,opsi_d,opsi_e,kunci,pembahasan,poin_a,poin_b,poin_c,poin_d,poin_e,status,catatan" className="mt-3 min-h-32 w-full rounded-lg border p-3 font-mono text-sm" />
      <div className="mt-3 flex gap-3"><button type="button" disabled={busy || !csv.trim()} onClick={() => void inspectCsv(true)} className="rounded-lg border px-4 py-2 text-sm">Validasi & pratinjau</button><button type="button" disabled={busy || !preview || preview.validCount === 0} onClick={() => void inspectCsv(false)} className="rounded-lg bg-blue-700 px-4 py-2 text-sm text-white">Konfirmasi & impor valid</button></div>
      {preview && <div className="mt-4 space-y-2 text-sm"><p>{preview.validCount} valid · {preview.rejectedCount} ditolak · {preview.duplicateCount} duplikat</p>{preview.errors.map(error => <p key={`${error.rowNumber}-${error.message}`} className="text-red-700">Baris {error.rowNumber}: {error.message}</p>)}{preview.duplicates.map(duplicate => <p key={`${duplicate.rowNumber}-${duplicate.reason}`} className="text-amber-700">Baris {duplicate.rowNumber}: duplikat — {duplicate.reason}</p>)}{preview.preview.map(row => <div key={row.rowNumber} className="rounded bg-slate-50 p-2"><p className="truncate">Baris {row.rowNumber} · {row.sourceFile} #{row.sourceNumber} · {row.category} · kunci {row.correctOptionLabel ?? "—"}</p><p className="truncate text-slate-600">{row.questionText}</p><p className="text-xs text-slate-500">{row.reviewStatus}{row.reviewNote ? ` · ${row.reviewNote}` : ""}</p></div>)}</div>}
    </section>

    <section className="overflow-hidden rounded-2xl border bg-white">
      <h2 className="p-5 text-lg font-semibold">Soal terbaru</h2>
      <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-y bg-slate-50"><tr><th className="px-4 py-3">Pertanyaan</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Review</th><th className="px-4 py-3">Poin</th><th className="px-4 py-3">Aksi</th></tr></thead><tbody>{questions.map(question => <tr key={question.id} className="border-b last:border-0"><td className="max-w-xl truncate px-4 py-3">{question.question_text}</td><td className="px-4 py-3">{question.status}</td><td className="px-4 py-3">{question.review_status}</td><td className="px-4 py-3">{question.points}</td><td className="space-x-3 px-4 py-3"><button disabled={busy} onClick={() => void editQuestion(question.id)} className="text-blue-700 underline">Edit</button>{question.status !== "archived" && <button disabled={busy} onClick={() => void archiveQuestion(question)} className="text-red-700 underline">Arsip</button>}</td></tr>)}{questions.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-slate-500">Belum ada soal.</td></tr>}</tbody></table></div>
    </section>
  </div>;
}
