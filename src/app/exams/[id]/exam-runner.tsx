"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { getRemainingSeconds } from "@/modules/exams/timer";

type Option = { id: string; label: string; text: string };
type Question = { question_id: string; subject: string; position: number; question_text: string; question_image_url?: string | null; selected_option_id: string | null; options: Option[] };
type Exam = { attempt_id: string; package_id: string; started_at: string; expires_at: string; server_time: string; questions: Question[] };

export default function ExamRunner({ packageId, initialAttemptId }: { packageId: string; initialAttemptId: string | null }) {
  const [attemptId, setAttemptId] = useState(initialAttemptId);
  const [exam, setExam] = useState<Exam | null>(null);
  const [index, setIndex] = useState(0);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const offset = useRef(0);
  const submitted = useRef(false);

  const loadAttempt = useCallback(async (id: string) => {
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/exams/${packageId}/questions?attemptId=${encodeURIComponent(id)}`);
      const body = await response.json();
      if (!response.ok) {
        if (response.status === 403) {
          const submittedResponse = await fetch(`/api/exams/${packageId}/submit`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ attemptId: id }) });
          if (submittedResponse.ok) { window.location.assign(`/results/${encodeURIComponent(id)}`); return; }
        }
        throw new Error(body.error ?? "Attempt tidak tersedia");
      }
      setExam(body.exam); offset.current = Date.parse(body.exam.server_time) - Date.now();
      setRemaining(getRemainingSeconds(body.exam.expires_at, body.exam.server_time));
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Ujian gagal dimuat"); }
    finally { setBusy(false); }
  }, [packageId]);

  useEffect(() => { if (attemptId) void loadAttempt(attemptId); }, [attemptId, loadAttempt]);

  const submit = useCallback(async (automatic = false) => {
    if (!attemptId || submitted.current) return;
    if (!automatic && !window.confirm("Kumpulkan jawaban sekarang?")) return;
    submitted.current = true; setBusy(true); setError("");
    try {
      const response = await fetch(`/api/exams/${packageId}/submit`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ attemptId }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Ujian gagal dikumpulkan");
      window.location.assign(`/results/${encodeURIComponent(attemptId)}`);
    } catch (reason) { submitted.current = false; setError(reason instanceof Error ? reason.message : "Ujian gagal dikumpulkan"); }
    finally { setBusy(false); }
  }, [attemptId, packageId]);

  useEffect(() => {
    if (!exam) return;
    const interval = window.setInterval(() => {
      const next = getRemainingSeconds(exam.expires_at, new Date(Date.now() + offset.current).toISOString());
      setRemaining(next);
      if (next <= 0) { window.clearInterval(interval); void submit(true); }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [exam, submit]);

  async function begin() {
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/exams/${packageId}/start`, { method: "POST" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Ujian tidak dapat dimulai");
      const id = body.attempt.id as string; setAttemptId(id);
      window.history.replaceState(null, "", `/exams/${packageId}?attemptId=${encodeURIComponent(id)}`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Ujian tidak dapat dimulai"); }
    finally { setBusy(false); }
  }

  async function choose(optionId: string | null) {
    if (!exam || !attemptId || busy) return;
    const question = exam.questions[index];
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/exams/${packageId}/answer`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ attemptId, questionId: question.question_id, optionId }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Jawaban gagal disimpan");
      setExam(current => current ? { ...current, questions: current.questions.map((item, i) => i === index ? { ...item, selected_option_id: optionId } : item) } : current);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Jawaban gagal disimpan"); }
    finally { setBusy(false); }
  }

  const question = exam?.questions[index];
  const clock = remaining === null ? "--:--" : `${Math.floor(remaining / 60).toString().padStart(2, "0")}:${(remaining % 60).toString().padStart(2, "0")}`;

  return <>
    <Link href="/exams" className="text-sm text-blue-700">← Paket ujian</Link>
    {!attemptId ? <section className="mt-8 rounded-2xl border bg-white p-6"><h1 className="text-2xl font-bold">Mulai ujian</h1><p className="mt-2 text-slate-600">Waktu ujian dimulai setelah Anda menekan tombol di bawah. Jawaban tersimpan saat dipilih dan dapat dipulihkan setelah halaman dimuat ulang.</p><button disabled={busy} onClick={() => void begin()} className="mt-5 rounded-xl bg-blue-700 px-5 py-3 font-semibold text-white">{busy ? "Memulai…" : "Mulai sekarang"}</button></section> : busy && !exam ? <p className="mt-8">Memuat attempt…</p> : error && !exam ? <section className="mt-8 rounded-2xl border bg-white p-6"><p role="status" className="text-red-700">{error}</p><button onClick={() => attemptId && void loadAttempt(attemptId)} className="mt-4 rounded-lg border px-4 py-2">Coba muat ulang</button></section> : question ? <>
      <header className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-4"><div><h1 className="text-xl font-bold">Ujian berlangsung</h1><p className="text-sm text-slate-600">Soal {index + 1} dari {exam?.questions.length} · {question.subject}</p></div><p aria-live="off" className={`rounded-lg px-3 py-2 font-mono text-lg font-bold ${remaining !== null && remaining < 60 ? "bg-red-50 text-red-700" : "bg-slate-100"}`}>{clock}</p></header>
      <section className="mt-4 rounded-2xl border bg-white p-6"><p className="whitespace-pre-wrap text-lg">{question.question_text}</p>{question.question_image_url && <img src={question.question_image_url} alt="Ilustrasi soal" className="mt-4 max-h-96 rounded-lg object-contain" />}<div className="mt-6 space-y-3">{question.options.map(option => <label key={option.id} className={`flex cursor-pointer gap-3 rounded-xl border p-4 ${question.selected_option_id === option.id ? "border-blue-700 bg-blue-50" : ""}`}><input type="radio" name={question.question_id} checked={question.selected_option_id === option.id} disabled={busy} onChange={() => void choose(option.id)} /><span className="font-semibold">{option.label}.</span><span className="whitespace-pre-wrap">{option.text}</span></label>)}</div><div className="mt-4 flex flex-wrap items-center justify-between gap-3"><button disabled={busy || !question.selected_option_id} onClick={() => void choose(null)} className="text-sm text-slate-600 underline">Hapus jawaban</button><div className="flex gap-2"><button disabled={busy || index === 0} onClick={() => setIndex(current => current - 1)} className="rounded-lg border px-4 py-2">Sebelumnya</button><button disabled={busy || index >= (exam?.questions.length ?? 1) - 1} onClick={() => setIndex(current => current + 1)} className="rounded-lg border px-4 py-2">Berikutnya</button></div></div></section>
      {error && <p role="status" className="mt-3 text-sm text-red-700">{error}</p>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-slate-500">Jawaban yang sudah dipilih: {exam?.questions.filter(item => item.selected_option_id).length} / {exam?.questions.length}</p><button disabled={busy} onClick={() => void submit()} className="rounded-xl bg-emerald-700 px-5 py-3 font-semibold text-white">{busy ? "Menyimpan…" : "Kumpulkan ujian"}</button></div>
    </> : <p className="mt-8 rounded-xl border bg-white p-5">Paket ini belum memiliki soal.</p>}
  </>;
}
