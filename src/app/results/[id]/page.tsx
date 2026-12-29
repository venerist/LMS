import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getExamResultForUser } from "@/modules/results/service";
import { uuidParamSchema } from "@/modules/exams/schemas";

type ExamResult = {
  attempt_id: string; status: string; total_score: number; correct_count: number;
  answered_count: number; subject_breakdown?: Record<string, { score: number; correct_count: number; answered_count: number; total_questions: number }>;
  show_explanation?: boolean;
  review?: Array<{ question_id: string; question_text: string; subject: string; position: number; selected_option_id: string | null; correct_option_id: string | null; is_correct: boolean; explanation: string | null; options: Array<{ id: string; label: string; text: string; is_correct: boolean; selected: boolean; weight: number | null }> }>;
};

export default async function ResultPage({ params }: { params: Promise<{ id: string }> }) {
  const { supabase } = await requireUser();
  const { id } = await params;
  if (!uuidParamSchema.safeParse(id).success) notFound();
  const result = await getExamResultForUser(supabase, id) as ExamResult;
  return <main className="mx-auto max-w-3xl px-6 py-12">
    <Link href="/results" className="text-sm text-blue-700">← Riwayat hasil</Link>
    <h1 className="mt-4 text-3xl font-bold">Hasil ujian</h1>
    <section className="mt-6 grid gap-3 sm:grid-cols-3">{[["Skor", result.total_score], ["Jawaban benar", result.correct_count], ["Terjawab", result.answered_count]].map(([label, value]) => <div key={String(label)} className="rounded-2xl border bg-white p-5"><p className="text-sm text-slate-500">{label}</p><p className="mt-1 text-2xl font-bold">{value}</p></div>)}</section>
    {result.subject_breakdown && <section className="mt-6 rounded-2xl border bg-white p-5"><h2 className="font-semibold">Rincian per kategori</h2><div className="mt-3 divide-y">{Object.entries(result.subject_breakdown).map(([subject, item]) => <div key={subject} className="flex justify-between gap-4 py-3 text-sm"><span>{subject} · {item.correct_count}/{item.total_questions} benar</span><strong>{item.score} poin</strong></div>)}</div></section>}
    {result.show_explanation && <section className="mt-6 space-y-4"><h2 className="text-xl font-semibold">Tinjauan jawaban</h2>{(result.review ?? []).map((item, index) => <article key={item.question_id} className="rounded-2xl border bg-white p-5"><div className="flex flex-wrap justify-between gap-2 text-sm text-slate-500"><span>Soal {index + 1} · {item.subject}</span><strong className={item.is_correct ? "text-emerald-700" : "text-rose-700"}>{item.is_correct ? "Benar" : item.selected_option_id ? "Belum tepat" : "Tidak dijawab"}</strong></div><p className="mt-3 whitespace-pre-wrap font-medium">{item.question_text}</p><ol className="mt-3 space-y-2">{item.options.map(option => <li key={option.id} className={`rounded-lg border p-3 text-sm ${option.is_correct ? "border-emerald-400 bg-emerald-50" : option.selected ? "border-rose-300 bg-rose-50" : ""}`}><span className="font-semibold">{option.label}. </span>{option.text}{item.subject === "PRACTICAL" && option.weight !== null ? <span className="ml-2 text-slate-500">({option.weight} poin)</span> : null}</li>)}</ol>{item.explanation && <p className="mt-4 whitespace-pre-wrap text-sm text-slate-700"><strong>Pembahasan: </strong>{item.explanation}</p>}</article>)}</section>}
  </main>;
}
