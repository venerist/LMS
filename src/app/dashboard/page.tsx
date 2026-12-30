import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getUserRole } from "@/lib/security/guards";

export default async function DashboardPage() {
  const { supabase, user } = await requireUser();
  const role = await getUserRole(supabase, user.id);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 p-6 lg:p-8">
      <main className="mx-auto max-w-5xl space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link href="/" className="text-xs font-medium text-indigo-600 hover:underline">
              ← Beranda
            </Link>
            <h1 className="mt-2 text-2xl font-bold text-slate-900">Dashboard Peserta</h1>
            <p className="mt-1 text-sm text-slate-600">
              Masuk sebagai <strong className="text-slate-900">{user.email}</strong>
            </p>
          </div>
          <span
            className={`rounded-full border px-3 py-1 text-xs font-bold uppercase ${
              role === "admin"
                ? "border-indigo-200 bg-indigo-50 text-indigo-700"
                : "border-slate-200 bg-white text-slate-600"
            }`}
          >
            {role}
          </span>
        </div>

        <section className="grid gap-4 md:grid-cols-2">
          <Link
            href="/exams"
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs transition hover:border-indigo-400"
          >
            <span className="inline-block rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700">
              Simulasi CAT
            </span>
            <h2 className="mt-3 text-lg font-bold text-slate-900">Paket Ujian</h2>
            <p className="mt-1 text-sm text-slate-600">
              Lihat paket terbit dan mulai simulasi asesmen berwaktu dengan autosave.
            </p>
          </Link>
          <Link
            href="/results"
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs transition hover:border-indigo-400"
          >
            <span className="inline-block rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
              Evaluasi
            </span>
            <h2 className="mt-3 text-lg font-bold text-slate-900">Riwayat & Hasil Ujian</h2>
            <p className="mt-1 text-sm text-slate-600">
              Periksa skor per kategori (TWK/TIU/TKP) dan pembahasan setelah selesai.
            </p>
          </Link>
        </section>

        {role === "admin" && (
          <section className="space-y-4">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
              Panel Administrator
            </h2>
            <div className="grid gap-4 md:grid-cols-3">
              <Link
                href="/admin/questions"
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:border-indigo-400"
              >
                <h3 className="font-bold text-slate-900">Bank Soal & Verifikasi</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  Kategori, soal, verifikasi manusia, bobot TKP, dan impor CSV.
                </p>
              </Link>
              <Link
                href="/admin/packages"
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:border-indigo-400"
              >
                <h3 className="font-bold text-slate-900">Paket Ujian</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  Komposisi soal, durasi, snapshot versi, dan publikasi.
                </p>
              </Link>
              <Link
                href="/admin/users"
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:border-indigo-400"
              >
                <h3 className="font-bold text-slate-900">Pengguna Internal</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  Undangan akun internal dan pengelolaan akses.
                </p>
              </Link>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
