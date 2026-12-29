import Link from "next/link";
import { requireUser } from "@/lib/auth";
import ExamCatalog from "./exam-catalog";

export default async function ExamsPage() {
  await requireUser();
  return <main className="mx-auto max-w-5xl px-6 py-12">
    <Link href="/dashboard" className="text-sm text-blue-700">← Dashboard</Link>
    <h1 className="mt-4 text-3xl font-bold">Paket ujian</h1>
    <p className="mt-2 text-slate-600">Pilih paket yang tersedia untuk memulai.</p>
    <ExamCatalog />
  </main>;
}
