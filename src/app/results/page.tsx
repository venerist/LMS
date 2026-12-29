import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listResultHistoryForUser } from "@/modules/results/service";

export default async function ResultsPage() {
  const { supabase, user } = await requireUser();
  const history = await listResultHistoryForUser(supabase, user.id, { page: 1, pageSize: 50 });
  return <main className="mx-auto max-w-5xl px-6 py-12">
    <Link href="/exams" className="text-sm text-blue-700">← Paket ujian</Link>
    <h1 className="mt-4 text-3xl font-bold">Riwayat hasil</h1>
    <div className="mt-6 overflow-hidden rounded-2xl border bg-white"><table className="w-full text-left text-sm"><thead className="border-b bg-slate-50"><tr><th className="px-4 py-3">Tanggal</th><th className="px-4 py-3">Skor</th><th className="px-4 py-3">Benar</th><th className="px-4 py-3">Dijawab</th><th /></tr></thead><tbody>{history.items.map(item => <tr key={item.attempt_id} className="border-b last:border-0"><td className="px-4 py-3">{new Date(item.calculated_at).toLocaleString("id-ID")}</td><td className="px-4 py-3">{item.total_score}</td><td className="px-4 py-3">{item.correct_count}</td><td className="px-4 py-3">{item.answered_count}</td><td className="px-4 py-3"><Link className="text-blue-700 underline" href={`/results/${item.attempt_id}`}>Lihat</Link></td></tr>)}{history.items.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-slate-500">Belum ada hasil ujian.</td></tr>}</tbody></table></div>
  </main>;
}
