import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getExamResultForUser } from "@/modules/results/service";
import { uuidParamSchema } from "@/modules/exams/schemas";

type SubjectStat = {
  score: number;
  correct_count: number;
  answered_count: number;
  total_questions: number;
};

type ReviewOption = {
  id: string;
  label: string;
  text: string;
  is_correct: boolean;
  selected: boolean;
  weight: number | null;
};

type ReviewItem = {
  question_id: string;
  question_text: string;
  subject: string;
  position: number;
  selected_option_id: string | null;
  correct_option_id: string | null;
  is_correct: boolean;
  explanation: string | null;
  options: ReviewOption[];
};

type ExamResult = {
  attempt_id: string;
  status: string;
  total_score: number;
  correct_count: number;
  answered_count: number;
  calculated_at?: string;
  subject_breakdown?: Record<string, SubjectStat>;
  show_explanation?: boolean;
  review?: ReviewItem[];
};

const CATEGORY_META: Record<string, { short: string; full: string; color: string }> = {
  GENERAL: {
    short: "TWK",
    full: "Tes Wawasan Kebangsaan",
    color: "bg-blue-50 text-blue-700 border-blue-200",
  },
  LOGIC: {
    short: "TIU",
    full: "Tes Intelegensia Umum",
    color: "bg-purple-50 text-purple-700 border-purple-200",
  },
  PRACTICAL: {
    short: "TKP",
    full: "Tes Karakteristik Pribadi",
    color: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
};

export default async function ResultPage({ params }: { params: Promise<{ id: string }> }) {
  const { supabase } = await requireUser();
  const { id } = await params;
  if (!uuidParamSchema.safeParse(id).success) notFound();
  const result = (await getExamResultForUser(supabase, id)) as ExamResult;

  const breakdownEntries = Object.entries(result.subject_breakdown ?? {});
  const totalQuestions = breakdownEntries.reduce((sum, [, stat]) => sum + stat.total_questions, 0);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 p-6 lg:p-8">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-indigo-600">
          <Link href="/results" className="hover:underline">
            ← Riwayat Hasil
          </Link>
          <Link href="/exams" className="hover:underline">
            Paket Ujian
          </Link>
          <Link href="/dashboard" className="hover:underline">
            Dashboard
          </Link>
        </div>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">Peserta / Laporan Hasil</p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">Hasil Ujian</h1>
            {result.calculated_at && (
              <p className="mt-1 text-xs text-slate-500">
                Diselesaikan pada {new Date(result.calculated_at).toLocaleString("id-ID")}
              </p>
            )}
          </div>
          <span
            className={`rounded-full border px-3 py-1 text-xs font-bold uppercase ${
              result.status === "expired"
                ? "border-amber-200 bg-amber-50 text-amber-800"
                : "border-emerald-200 bg-emerald-50 text-emerald-700"
            }`}
          >
            {result.status === "expired" ? "Waktu Habis" : "Submitted"}
          </span>
        </div>

        {/* Summary Cards */}
        <section className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-indigo-200 bg-white p-5 shadow-2xs">
            <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
              Skor Total
            </p>
            <p className="mt-2 font-mono text-3xl font-extrabold text-slate-900">
              {result.total_score}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
              Jawaban Benar
            </p>
            <p className="mt-2 font-mono text-3xl font-extrabold text-slate-900">
              {result.correct_count}
              {totalQuestions > 0 && (
                <span className="ml-1 text-base font-medium text-slate-400">
                  / {totalQuestions}
                </span>
              )}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Soal Terjawab
            </p>
            <p className="mt-2 font-mono text-3xl font-extrabold text-slate-900">
              {result.answered_count}
              {totalQuestions > 0 && (
                <span className="ml-1 text-base font-medium text-slate-400">
                  / {totalQuestions}
                </span>
              )}
            </p>
          </div>
        </section>

        {/* Per-Category Breakdown */}
        {breakdownEntries.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
            <h2 className="text-base font-bold text-slate-900">Rincian Skor per Kategori</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {breakdownEntries.map(([subject, item]) => {
                const meta = CATEGORY_META[subject] ?? {
                  short: subject,
                  full: subject,
                  color: "bg-slate-100 text-slate-700 border-slate-200",
                };
                return (
                  <div
                    key={subject}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${meta.color}`}
                      >
                        {meta.short}
                      </span>
                      <span className="font-mono text-lg font-extrabold text-slate-900">
                        {item.score}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-slate-600">{meta.full}</p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {subject === "PRACTICAL"
                        ? `${item.answered_count}/${item.total_questions} dijawab`
                        : `${item.correct_count}/${item.total_questions} benar · ${item.answered_count} dijawab`}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Answer Review & Explanation */}
        {result.show_explanation ? (
          <section className="space-y-4">
            <h2 className="text-lg font-bold text-slate-900">
              Tinjauan Jawaban & Pembahasan
            </h2>
            {(result.review ?? []).map((item, index) => {
              const meta = CATEGORY_META[item.subject] ?? {
                short: item.subject,
                full: item.subject,
                color: "bg-slate-100 text-slate-700 border-slate-200",
              };
              const isPractical = item.subject === "PRACTICAL";
              const selectedOption = item.options.find((o) => o.selected);

              let statusLabel = "Tidak dijawab";
              let statusClass = "border-slate-200 bg-slate-100 text-slate-600";
              if (item.selected_option_id) {
                if (isPractical) {
                  statusLabel =
                    selectedOption?.weight !== null && selectedOption?.weight !== undefined
                      ? `Skor: ${selectedOption.weight} poin`
                      : "Terjawab";
                  statusClass = "border-indigo-200 bg-indigo-50 text-indigo-700";
                } else if (item.is_correct) {
                  statusLabel = "Benar (+5)";
                  statusClass = "border-emerald-200 bg-emerald-50 text-emerald-700";
                } else {
                  statusLabel = "Belum tepat (0)";
                  statusClass = "border-rose-200 bg-rose-50 text-rose-700";
                }
              }

              return (
                <article
                  key={item.question_id}
                  className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">
                        Soal {item.position || index + 1}
                      </span>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${meta.color}`}
                      >
                        {meta.short}
                      </span>
                    </div>
                    <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${statusClass}`}>
                      {statusLabel}
                    </span>
                  </div>

                  <p className="mt-4 whitespace-pre-wrap text-sm lg:text-[15px] leading-relaxed text-slate-800">
                    {item.question_text}
                  </p>

                  <ol className="mt-4 space-y-2">
                    {item.options.map((option) => {
                      let optClass = "border-slate-200 bg-white text-slate-700";
                      if (isPractical && option.selected) {
                        optClass = "border-indigo-400 bg-indigo-50 text-slate-900";
                      } else if (option.is_correct) {
                        optClass = "border-emerald-400 bg-emerald-50 text-emerald-900";
                      } else if (option.selected) {
                        optClass = "border-rose-300 bg-rose-50 text-rose-900";
                      }

                      return (
                        <li
                          key={option.id}
                          className={`flex items-start justify-between gap-3 rounded-xl border p-3 text-sm ${optClass}`}
                        >
                          <div className="flex gap-2.5">
                            <span className="font-bold">{option.label}.</span>
                            <span className="whitespace-pre-wrap">{option.text}</span>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5 text-[11px] font-bold">
                            {isPractical && option.weight !== null && (
                              <span className="rounded bg-white/80 px-2 py-0.5 text-slate-700 border border-slate-200">
                                {option.weight} poin
                              </span>
                            )}
                            {option.selected && (
                              <span className="rounded bg-slate-900 px-2 py-0.5 text-white">
                                Pilihanmu
                              </span>
                            )}
                            {!isPractical && option.is_correct && (
                              <span className="rounded bg-emerald-600 px-2 py-0.5 text-white">
                                Kunci
                              </span>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ol>

                  {item.explanation && (
                    <div className="mt-4 rounded-xl border border-indigo-100 bg-indigo-50/50 p-4 text-sm leading-relaxed text-slate-700">
                      <p className="text-xs font-bold uppercase tracking-wider text-indigo-700 mb-1">
                        Pembahasan
                      </p>
                      <p className="whitespace-pre-wrap">{item.explanation}</p>
                    </div>
                  )}
                </article>
              );
            })}
          </section>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
            Pembahasan soal tidak diaktifkan untuk versi paket ujian ini.
          </div>
        )}
      </div>
    </div>
  );
}
