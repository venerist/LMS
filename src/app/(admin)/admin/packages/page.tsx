import Link from "next/link";
import { requireAdminPage } from "@/lib/auth";
import { listAdminPackages } from "@/modules/packages/service";
import { listAdminQuestions } from "@/modules/questions/service";
import PackageManager from "./package-manager";

export default async function AdminPackagesPage() {
  await requireAdminPage();
  const [packagesPage, questionsPage] = await Promise.all([
    listAdminPackages({ page: 1, pageSize: 50 }),
    listAdminQuestions({ page: 1, pageSize: 100, status: "published" }),
  ]);
  return <main className="mx-auto max-w-6xl px-6 py-12">
    <div className="flex gap-4 text-sm"><Link href="/admin/questions" className="text-blue-700 underline">Bank soal</Link><Link href="/dashboard" className="text-blue-700">← Dashboard</Link></div>
    <div className="mt-4"><Link href="/admin/users" className="text-sm text-blue-700 underline">Kelola akun internal</Link></div>
    <h1 className="mt-3 text-3xl font-bold">Paket ujian</h1>
    <p className="mt-1 text-slate-600">{packagesPage.total} paket · {questionsPage.total} soal terbit</p>
    <PackageManager initialPackages={packagesPage.items} publishedQuestions={questionsPage.items} />
  </main>;
}
