import Link from "next/link";
import { requireAdminPage } from "@/lib/auth";
import { listAdminQuestions, listSubjects } from "@/modules/questions/service";

export default async function AdminQuestionsPage() {
  await requireAdminPage();
  const [subjects, questionsPage] = await Promise.all([
    listSubjects(),
    listAdminQuestions({ page: 1, pageSize: 20 }),
  ]);

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <div className="flex items-center justify-between">
        <div>
          <Link href="/dashboard" className="text-sm text-blue-700">
            ← Dashboard
          </Link>
          <h1 className="mt-3 text-3xl font-bold">Admin Question Bank</h1>
          <p className="mt-1 text-slate-600">
            Total soal: {questionsPage.total} · Total kategori: {subjects.length}
          </p>
        </div>
      </div>

      <section className="mt-8">
        <h2 className="text-xl font-semibold">Kategori (Subjects)</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {subjects.length === 0 ? (
            <p className="text-sm text-slate-500">
              Belum ada kategori. Tambahkan via <code>POST /api/admin/subjects</code>.
            </p>
          ) : (
            subjects.map((subject) => (
              <span
                key={subject.id}
                className="rounded-lg border bg-white px-3 py-1.5 text-sm font-medium"
              >
                {subject.code} — {subject.name}
              </span>
            ))
          )}
        </div>
      </section>

      <section className="mt-8">
        <h2 className="text-xl font-semibold">Daftar Soal Terbaru</h2>
        <div className="mt-3 overflow-x-auto rounded-xl border bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-medium">Pertanyaan</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Poin</th>
                <th className="px-4 py-3 font-medium">Kesulitan</th>
              </tr>
            </thead>
            <tbody>
              {questionsPage.items.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                    Belum ada soal. Gunakan <code>POST /api/admin/questions</code> atau{" "}
                    <code>POST /api/admin/questions/import</code>.
                  </td>
                </tr>
              ) : (
                questionsPage.items.map((q) => (
                  <tr key={q.id} className="border-b last:border-b-0">
                    <td className="max-w-lg truncate px-4 py-3">{q.question_text}</td>
                    <td className="px-4 py-3">
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-xs uppercase">
                        {q.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">{q.points}</td>
                    <td className="px-4 py-3">{q.difficulty ?? "—"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
