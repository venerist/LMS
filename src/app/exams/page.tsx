import Link from "next/link";
import { requireUser } from "@/lib/auth";
import ExamCatalog from "./exam-catalog";

export default async function ExamsPage() {
  await requireUser();
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 p-6 lg:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-indigo-600">
          <Link href="/dashboard" className="hover:underline">
            ← Dashboard
          </Link>
          <Link href="/results" className="hover:underline">
            Riwayat Hasil
          </Link>
        </div>

        <div>
          <p className="text-xs font-medium text-slate-500">Peserta / Katalog</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Paket Ujian</h1>
          <p className="mt-1 text-sm text-slate-600">
            Pilih paket try out yang sudah diterbitkan untuk memulai simulasi CAT.
          </p>
        </div>

        <ExamCatalog />
      </div>
    </div>
  );
}
