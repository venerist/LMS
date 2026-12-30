import Link from "next/link";
import { requireAdminPage } from "@/lib/auth";
import InternalUsersManager from "./users-manager";

export default async function AdminUsersPage() {
  await requireAdminPage();
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 p-6 lg:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-indigo-600">
          <Link href="/dashboard" className="hover:underline">
            ← Dashboard
          </Link>
          <Link href="/admin/questions" className="hover:underline">
            Bank Soal
          </Link>
          <Link href="/admin/packages" className="hover:underline">
            Paket Ujian
          </Link>
        </div>

        <div>
          <p className="text-xs font-medium text-slate-500">Admin / Pengguna Internal</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Manajemen Akun Internal</h1>
          <p className="mt-1 text-sm text-slate-600">
            Undang anggota internal melalui email. Akun publik tidak dapat mendaftar atau menetapkan
            role sendiri.
          </p>
        </div>

        <InternalUsersManager />
      </div>
    </div>
  );
}
