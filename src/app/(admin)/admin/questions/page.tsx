import Link from "next/link";
import { requireAdminPage } from "@/lib/auth";
import { listAdminQuestions, listSubjects } from "@/modules/questions/service";
import QuestionBankClient from "./question-bank-client";

export default async function AdminQuestionsPage() {
  await requireAdminPage();
  const [subjects, questionsPage] = await Promise.all([
    listSubjects(),
    listAdminQuestions({ page: 1, pageSize: 50 }),
  ]);

  return <main className="mx-auto max-w-6xl px-6 py-12">
    <div className="flex gap-4 text-sm"><Link href="/dashboard" className="text-blue-700">← Dashboard</Link><Link href="/admin/packages" className="text-blue-700 underline">Paket ujian</Link></div>
    <h1 className="mt-3 text-3xl font-bold">Bank Soal</h1>
    <p className="mt-1 text-slate-600">{questionsPage.total} soal · {subjects.length} kategori</p>
    <QuestionBankClient initialSubjects={subjects} initialQuestions={questionsPage.items} />
  </main>;
}
