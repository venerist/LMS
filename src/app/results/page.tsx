import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listResultHistoryForUser } from "@/modules/results/service";

const SUBJ_SHORT: Record<string, string> = {
  GENERAL: "TWK",
  LOGIC: "TIU",
  PRACTICAL: "TKP",
};

type BreakdownEntry = {
  score: number;
  correct_count: number;
  answered_count: number;
  total_questions: number;
};

export default async function ResultsPage() {
  const { supabase, user } = await requireUser();
  const history = await listResultHistoryForUser(supabase, user.id, { page: 1, pageSize: 50 });

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 p-6 lg:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-indigo-600">
          <Link href="/dashboard" className="hover:underline">
            ← Dashboard
          </Link>
          <Link href="/exams" className="hover:underline">
            Paket Ujian
          </Link>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">Peserta / Riwayat</p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">Riwayat & Hasil Ujian</h1>
            <p className="mt-1 text-sm text-slate-600">
              {history.total} sesi ujian tersimpan.
            </p>
          </div>
          <Link
            href="/exams"
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
          >
            + Mulai Ujian Baru
          </Link>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3">Skor Total</th>
                  <th className="px-4 py-3">Rincian Kategori</th>
                  <th className="px-4 py-3">Benar / Dijawab</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.items.map((item) => {
                  const breakdown = (item.subject_breakdown ?? {}) as Record<string, BreakdownEntry>;
                  const entries = Object.entries(breakdown);
                  return (
                    <tr key={item.attempt_id} className="transition hover:bg-slate-50">
                      <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-600">
                        {new Date(item.calculated_at).toLocaleString("id-ID")}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <span className="font-mono text-base font-bold text-indigo-700">
                          {item.total_score}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap gap-1.5">
                          {entries.length > 0 ? (
                            entries.map(([code, stat]) => (
                              <span
                                key={code}
                                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700"
                              >
                                {SUBJ_SHORT[code] ?? code}: {stat.score}
                              </span>
                            ))
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-700">
                        <strong className="text-emerald-700">{item.correct_count}</strong> benar ·{" "}
                        {item.answered_count} dijawab
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right">
                        <Link
                          href={`/results/${item.attempt_id}`}
                          className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
                        >
                          Lihat Detail
                        </Link>
                      </td>
                    </tr>
                  );
                })}
                {history.items.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-6 py-12 text-center text-sm text-slate-500">
                      Belum ada hasil ujian.{" "}
                      <Link href="/exams" className="font-semibold text-indigo-600 underline">
                        Mulai simulasi pertama Anda
                      </Link>
                      .
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
