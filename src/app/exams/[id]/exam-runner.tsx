"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CatExamRoom, type ExamQuestion } from "./cat-exam-room";

type ExamPayload = {
  attempt_id: string;
  package_id: string;
  started_at: string;
  expires_at: string;
  server_time: string;
  questions: ExamQuestion[];
};

export default function ExamRunner({
  packageId,
  packageTitle,
  initialAttemptId,
}: {
  packageId: string;
  packageTitle: string;
  initialAttemptId: string | null;
}) {
  const [attemptId, setAttemptId] = useState(initialAttemptId);
  const [exam, setExam] = useState<ExamPayload | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const loadAttempt = useCallback(
    async (id: string) => {
      setBusy(true);
      setError("");
      try {
        const response = await fetch(
          `/api/exams/${encodeURIComponent(packageId)}/questions?attemptId=${encodeURIComponent(id)}`
        );
        const body = await response.json().catch(() => ({}));
        if (!response.ok) {
          if (response.status === 403) {
            const submittedResponse = await fetch(
              `/api/exams/${encodeURIComponent(packageId)}/submit`,
              {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ attemptId: id }),
              }
            );
            if (submittedResponse.ok) {
              window.location.assign(`/results/${encodeURIComponent(id)}`);
              return;
            }
          }
          throw new Error(body.error ?? "Attempt tidak tersedia");
        }
        setExam(body.exam as ExamPayload);
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : "Ujian gagal dimuat");
      } finally {
        setBusy(false);
      }
    },
    [packageId]
  );

  useEffect(() => {
    if (attemptId) void loadAttempt(attemptId);
  }, [attemptId, loadAttempt]);

  async function begin() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/exams/${encodeURIComponent(packageId)}/start`, {
        method: "POST",
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error ?? "Ujian tidak dapat dimulai");
      const id = body.attempt.id as string;
      setAttemptId(id);
      window.history.replaceState(
        null,
        "",
        `/exams/${encodeURIComponent(packageId)}?attemptId=${encodeURIComponent(id)}`
      );
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Ujian tidak dapat dimulai");
    } finally {
      setBusy(false);
    }
  }

  if (exam) {
    return (
      <CatExamRoom
        packageId={packageId}
        attemptId={exam.attempt_id}
        packageTitle={packageTitle}
        expiresAt={exam.expires_at}
        serverTime={exam.server_time}
        initialQuestions={exam.questions}
      />
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <Link href="/exams" className="text-sm font-medium text-indigo-600 hover:underline">
        ← Paket ujian
      </Link>

      {!attemptId ? (
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-8 shadow-2xs">
          <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
            Simulasi CAT
          </p>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">{packageTitle}</h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            Waktu ujian berjalan berdasarkan jam server segera setelah Anda menekan tombol di
            bawah. Jawaban tersimpan otomatis setiap dipilih dan dapat dipulihkan jika halaman
            dimuat ulang. Gunakan shortcut keyboard <kbd className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">A–E</kbd>,{" "}
            <kbd className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">← / →</kbd>, dan{" "}
            <kbd className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">Space</kbd> (ragu-ragu).
          </p>
          {error && (
            <p
              role="status"
              className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700"
            >
              {error}
            </p>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => void begin()}
            className="mt-6 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {busy ? "Memulai sesi ujian..." : "Mulai sekarang"}
          </button>
        </section>
      ) : busy ? (
        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
          Memuat sesi ujian...
        </div>
      ) : (
        <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-8">
          <p role="status" className="text-sm font-medium text-rose-700">
            {error || "Attempt tidak tersedia."}
          </p>
          <button
            type="button"
            onClick={() => attemptId && void loadAttempt(attemptId)}
            className="mt-4 rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium hover:bg-slate-50"
          >
            Coba muat ulang
          </button>
        </section>
      )}
    </main>
  );
}
