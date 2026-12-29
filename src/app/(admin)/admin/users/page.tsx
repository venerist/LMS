import Link from "next/link";
import { requireAdminPage } from "@/lib/auth";
import InternalUsersManager from "./users-manager";

export default async function AdminUsersPage() {
  await requireAdminPage();
  return <main className="mx-auto max-w-5xl px-6 py-12">
    <Link href="/dashboard" className="text-sm text-blue-700">← Dashboard</Link>
    <h1 className="mt-4 text-3xl font-bold">Akun internal</h1>
    <p className="mt-2 text-slate-600">Undang anggota internal melalui email. Akun publik tidak dapat membuat role sendiri.</p>
    <InternalUsersManager />
  </main>;
}
