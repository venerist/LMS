"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { getRemainingSeconds } from "@/modules/exams/timer";

export type ExamOption = {
  id: string;
  label: "A" | "B" | "C" | "D" | "E" | string;
  text: string;
};

export type ExamQuestion = {
  question_id: string;
  subject: "GENERAL" | "LOGIC" | "PRACTICAL" | string;
  position: number;
  question_text: string;
  question_image_url?: string | null;
  selected_option_id?: string | null;
  options: ExamOption[];
};

type CatExamRoomProps = {
  packageId: string;
  attemptId: string;
  packageTitle: string;
  expiresAt: string;
  serverTime: string;
  initialQuestions: ExamQuestion[];
};

const SUBJECT_LABEL: Record<string, string> = {
  GENERAL: "TWK (Tes Wawasan Kebangsaan)",
  LOGIC: "TIU (Tes Intelegensia Umum)",
  PRACTICAL: "TKP (Tes Karakteristik Pribadi)",
};

export function CatExamRoom({
  packageId,
  attemptId,
  packageTitle,
  expiresAt,
  serverTime,
  initialQuestions,
}: CatExamRoomProps) {
  const router = useRouter();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [filterMode, setFilterMode] = useState<"all" | "unanswered" | "doubt">("all");
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">("saved");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const submittedRef = useRef(false);
  const offsetRef = useRef(Date.parse(serverTime) - Date.now());

  const [answers, setAnswers] = useState<Record<string, string | null>>(() => {
    const initial: Record<string, string | null> = {};
    for (const q of initialQuestions) {
      initial[q.question_id] = q.selected_option_id ?? null;
    }
    return initial;
  });

  const [doubtSet, setDoubtSet] = useState<Record<string, boolean>>({});

  useEffect(() => {
    offsetRef.current = Date.parse(serverTime) - Date.now();
  }, [serverTime]);

  useEffect(() => {
    try {
      const cached = localStorage.getItem(`lms_doubt_${attemptId}`);
      if (cached) setDoubtSet(JSON.parse(cached));
    } catch {
      // Ignore blocked storage
    }
  }, [attemptId]);

  const toggleDoubt = useCallback(
    (questionId: string) => {
      setDoubtSet((prev) => {
        const next = { ...prev, [questionId]: !prev[questionId] };
        try {
          localStorage.setItem(`lms_doubt_${attemptId}`, JSON.stringify(next));
        } catch {
          // Ignore blocked storage
        }
        return next;
      });
    },
    [attemptId]
  );

  const [remainingSeconds, setRemainingSeconds] = useState<number>(() =>
    getRemainingSeconds(expiresAt, serverTime)
  );

  const handleSubmitExam = useCallback(async () => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    setIsSubmitting(true);
    setSaveError(null);
    try {
      const res = await fetch(`/api/exams/${encodeURIComponent(packageId)}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attemptId }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? "Gagal mengirim ujian");
      }
      try {
        localStorage.removeItem(`lms_doubt_${attemptId}`);
      } catch {
        // Ignore blocked storage
      }
      router.push(`/results/${encodeURIComponent(attemptId)}`);
      router.refresh();
    } catch (err) {
      submittedRef.current = false;
      setSaveState("error");
      setSaveError(err instanceof Error ? err.message : "Gagal mengirim ujian");
      setIsSubmitting(false);
    }
  }, [attemptId, packageId, router]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      const left = getRemainingSeconds(
        expiresAt,
        new Date(Date.now() + offsetRef.current).toISOString()
      );
      setRemainingSeconds(left);
      if (left <= 0) {
        window.clearInterval(interval);
        void handleSubmitExam();
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [expiresAt, handleSubmitExam]);

  const currentQuestion = initialQuestions[currentIndex];

  const handleSelectOption = useCallback(
    async (questionId: string, optionId: string | null) => {
      setAnswers((prev) => ({ ...prev, [questionId]: optionId }));
      setSaveState("saving");
      setSaveError(null);

      try {
        const res = await fetch(`/api/exams/${encodeURIComponent(packageId)}/answer`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            attemptId,
            questionId,
            optionId,
          }),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error ?? "Jawaban gagal disimpan");
        }
        setSaveState("saved");
      } catch (err) {
        setSaveState("error");
        setSaveError(err instanceof Error ? err.message : "Jawaban gagal disimpan");
      }
    },
    [attemptId, packageId]
  );

  // Keyboard shortcuts: A-E, ArrowLeft, ArrowRight, Space
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        confirmSubmitOpen
      ) {
        return;
      }

      const key = e.key.toUpperCase();
      if (["A", "B", "C", "D", "E"].includes(key) && currentQuestion) {
        const matched = currentQuestion.options.find((o) => o.label === key);
        if (matched) {
          e.preventDefault();
          void handleSelectOption(currentQuestion.question_id, matched.id);
        }
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setCurrentIndex((i) => Math.min(initialQuestions.length - 1, i + 1));
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setCurrentIndex((i) => Math.max(0, i - 1));
      } else if (e.code === "Space" && currentQuestion) {
        e.preventDefault();
        toggleDoubt(currentQuestion.question_id);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentQuestion, initialQuestions.length, handleSelectOption, toggleDoubt, confirmSubmitOpen]);

  const stats = useMemo(() => {
    let answered = 0;
    let doubt = 0;
    for (const q of initialQuestions) {
      if (answers[q.question_id]) answered++;
      if (doubtSet[q.question_id]) doubt++;
    }
    return {
      total: initialQuestions.length,
      answered,
      unanswered: initialQuestions.length - answered,
      doubt,
    };
  }, [initialQuestions, answers, doubtSet]);

  const filteredQuestions = useMemo(() => {
    return initialQuestions
      .map((q, idx) => ({ q, idx }))
      .filter(({ q }) => {
        if (filterMode === "unanswered") return !answers[q.question_id];
        if (filterMode === "doubt") return Boolean(doubtSet[q.question_id]);
        return true;
      });
  }, [initialQuestions, filterMode, answers, doubtSet]);

  const formatTimer = (secs: number) => {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    return [h, m, s].map((v) => String(v).padStart(2, "0")).join(":");
  };

  if (!currentQuestion) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center max-w-md">
          <p className="text-slate-700 font-medium">Tidak ada soal dalam paket ujian ini.</p>
        </div>
      </div>
    );
  }

  const isUrgent = remainingSeconds <= 300;
  const selectedOptionId = answers[currentQuestion.question_id];
  const isCurrentDoubt = Boolean(doubtSet[currentQuestion.question_id]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Sticky Header */}
      <header className="sticky top-0 z-20 h-16 bg-white border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-bold text-indigo-600 tracking-tight shrink-0">LMS CAT</span>
          <span className="text-slate-300">|</span>
          <h1 className="font-semibold text-slate-800 truncate">{packageTitle}</h1>
          <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-100">
            <span className="w-1.5 h-1.5 rounded-full bg-indigo-600" />
            {SUBJECT_LABEL[currentQuestion.subject] ?? currentQuestion.subject}
          </span>
        </div>

        <div className="flex items-center gap-4 lg:gap-6 shrink-0">
          <div className="hidden sm:flex flex-col w-40">
            <div className="flex justify-between text-xs text-slate-600 mb-1">
              <span>Terjawab</span>
              <span className="font-semibold tabular-nums">
                {stats.answered} / {stats.total}
              </span>
            </div>
            <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-indigo-600 transition-all duration-300"
                style={{ width: `${(stats.answered / Math.max(1, stats.total)) * 100}%` }}
              />
            </div>
          </div>

          <div
            className={`px-3 py-1.5 rounded-lg border font-mono text-sm font-bold tabular-nums flex items-center gap-2 ${
              isUrgent
                ? "bg-rose-50 border-rose-200 text-rose-700 animate-pulse"
                : "bg-slate-50 border-slate-200 text-slate-800"
            }`}
          >
            <span>⏱</span>
            <span>{formatTimer(remainingSeconds)}</span>
          </div>

          <div className="hidden md:flex items-center gap-1.5 text-xs font-medium">
            {saveState === "saving" && (
              <>
                <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
                <span className="text-slate-500">Menyimpan...</span>
              </>
            )}
            {saveState === "saved" && (
              <>
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span className="text-emerald-700">Tersimpan</span>
              </>
            )}
            {saveState === "error" && (
              <>
                <span className="w-2 h-2 rounded-full bg-rose-500" />
                <span className="text-rose-600">Gagal simpan</span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setConfirmSubmitOpen(true)}
            disabled={isSubmitting}
            className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition shadow-xs disabled:opacity-50"
          >
            Selesai Ujian
          </button>
        </div>
      </header>

      {/* Main Split Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 lg:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-6 lg:p-8 shadow-2xs">
          {saveError && (
            <div
              role="status"
              className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700"
            >
              {saveError}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pb-4 mb-6 border-b border-slate-100">
            <div>
              <span className="inline-block px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 text-xs font-bold tracking-wide uppercase">
                Soal No. {currentQuestion.position}
              </span>
              <p className="text-xs text-slate-500 mt-1.5">
                Kategori: {SUBJECT_LABEL[currentQuestion.subject] ?? currentQuestion.subject}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {selectedOptionId && (
                <button
                  type="button"
                  onClick={() => void handleSelectOption(currentQuestion.question_id, null)}
                  className="text-xs text-slate-500 hover:text-slate-800 underline"
                >
                  Hapus jawaban
                </button>
              )}
              {isCurrentDoubt && (
                <span className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-xs font-semibold">
                  Ditandai Ragu-ragu
                </span>
              )}
            </div>
          </div>

          <div className="max-w-none mb-8">
            {currentQuestion.question_text ? (
              <p className="text-base lg:text-[17px] leading-relaxed text-slate-800 whitespace-pre-line">
                {currentQuestion.question_text}
              </p>
            ) : currentQuestion.question_image_url ? (
              <p className="text-sm font-medium text-slate-600">
                Perhatikan gambar soal berikut, lalu pilih jawaban A–E yang paling tepat.
              </p>
            ) : (
              <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-3">
                Konten gambar soal belum tersedia.
              </p>
            )}
            {currentQuestion.question_image_url && (
              <div className="mt-4">
                <img
                  src={currentQuestion.question_image_url}
                  alt={`Ilustrasi Soal ${currentQuestion.position}`}
                  className="w-full max-h-[420px] rounded-xl border border-slate-200 object-contain bg-white p-2"
                />
              </div>
            )}
          </div>

          <div className="space-y-3" role="radiogroup" aria-label="Pilihan Jawaban">
            {currentQuestion.options.map((opt) => {
              const isSelected = selectedOptionId === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => void handleSelectOption(currentQuestion.question_id, opt.id)}
                  className={`w-full text-left p-4 rounded-xl border transition-all flex items-start gap-3.5 group ${
                    isSelected
                      ? "border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600"
                      : "border-slate-200 hover:border-slate-300 hover:bg-slate-50/70 bg-white"
                  }`}
                >
                  <span
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold shrink-0 transition ${
                      isSelected
                        ? "bg-indigo-600 text-white"
                        : "bg-slate-100 text-slate-700 group-hover:bg-slate-200"
                    }`}
                  >
                    {opt.label}
                  </span>
                  <span
                    className={`text-sm lg:text-[15px] leading-relaxed pt-1 flex-1 whitespace-pre-wrap ${
                      isSelected
                        ? "text-slate-900 font-medium"
                        : opt.text
                        ? "text-slate-700"
                        : "text-slate-400 italic"
                    }`}
                  >
                    {opt.text || `Pilih opsi ${opt.label} sesuai gambar di atas`}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-8 pt-6 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
              disabled={currentIndex === 0}
              className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-sm font-medium hover:bg-slate-50 disabled:opacity-40 transition"
            >
              ← Sebelumnya
            </button>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => toggleDoubt(currentQuestion.question_id)}
                className={`px-4 py-2.5 rounded-xl border text-sm font-semibold transition ${
                  isCurrentDoubt
                    ? "bg-amber-400 border-amber-500 text-slate-950"
                    : "bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100"
                }`}
              >
                ⚑ Ragu-ragu
              </button>

              <button
                type="button"
                onClick={() =>
                  setCurrentIndex((i) => Math.min(initialQuestions.length - 1, i + 1))
                }
                disabled={currentIndex === initialQuestions.length - 1}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-40 transition"
              >
                Selanjutnya →
              </button>
            </div>
          </div>

          <p className="mt-4 text-center text-xs text-slate-400">
            Shortcut: Tekan{" "}
            <kbd className="px-1.5 py-0.5 bg-slate-100 rounded text-slate-600">A–E</kbd> untuk
            memilih •{" "}
            <kbd className="px-1.5 py-0.5 bg-slate-100 rounded text-slate-600">← / →</kbd>{" "}
            Navigasi •{" "}
            <kbd className="px-1.5 py-0.5 bg-slate-100 rounded text-slate-600">Space</kbd> Ragu-ragu
          </p>
        </section>

        <aside className="lg:col-span-4 lg:sticky lg:top-22 bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs">
          <h2 className="font-bold text-slate-900 text-base">Navigasi Soal</h2>
          <p className="text-xs text-slate-500 mt-1">
            Terjawab: <strong className="text-emerald-700">{stats.answered}</strong> • Ragu-ragu:{" "}
            <strong className="text-amber-600">{stats.doubt}</strong> • Belum:{" "}
            <strong className="text-slate-700">{stats.unanswered}</strong>
          </p>

          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl mt-4 text-xs font-medium">
            {(
              [
                { id: "all", label: "Semua" },
                { id: "unanswered", label: "Belum" },
                { id: "doubt", label: "Ragu-ragu" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id)}
                className={`py-1.5 rounded-lg transition ${
                  filterMode === tab.id
                    ? "bg-white text-slate-900 shadow-2xs font-semibold"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-5 gap-2 mt-4 max-h-[380px] overflow-y-auto pr-1">
            {filteredQuestions.map(({ q, idx }) => {
              const isActive = idx === currentIndex;
              const isAnswered = Boolean(answers[q.question_id]);
              const isDoubt = Boolean(doubtSet[q.question_id]);

              let boxStyle = "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100";
              if (isActive) {
                boxStyle = "bg-indigo-600 border-indigo-600 text-white ring-2 ring-indigo-200";
              } else if (isDoubt) {
                boxStyle = "bg-amber-50 border-amber-400 text-amber-800";
              } else if (isAnswered) {
                boxStyle = "bg-emerald-50 border-emerald-400 text-emerald-800";
              }

              return (
                <button
                  key={q.question_id}
                  type="button"
                  onClick={() => setCurrentIndex(idx)}
                  className={`relative h-10 rounded-lg border text-xs font-bold tabular-nums transition ${boxStyle}`}
                >
                  {q.position}
                  {isDoubt && !isActive && (
                    <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-500 border border-white" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-2 gap-2 text-xs text-slate-600">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Terjawab
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Ragu-ragu
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-indigo-600" /> Aktif
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-slate-300" /> Belum Dijawab
            </span>
          </div>
        </aside>
      </main>

      {confirmSubmitOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">Akhiri & Kumpulkan Ujian?</h3>
            <p className="text-sm text-slate-600 mt-2">
              Pastikan seluruh jawaban sudah diperiksa. Setelah dikumpulkan, jawaban tidak dapat
              diubah lagi.
            </p>

            <div className="mt-4 p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-600">Soal Terjawab:</span>
                <span className="font-bold text-emerald-700">
                  {stats.answered} / {stats.total}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Belum Dijawab:</span>
                <span className="font-bold text-rose-600">{stats.unanswered}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Masih Ragu-ragu:</span>
                <span className="font-bold text-amber-600">{stats.doubt}</span>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmSubmitOpen(false)}
                disabled={isSubmitting}
                className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Kembali ke Soal
              </button>
              <button
                type="button"
                onClick={() => void handleSubmitExam()}
                disabled={isSubmitting}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold disabled:opacity-50"
              >
                {isSubmitting ? "Mengumpulkan..." : "Ya, Kumpulkan"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
