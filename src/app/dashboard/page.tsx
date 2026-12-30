import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getUserRole } from "@/lib/security/guards";

export default async function DashboardPage() {
  const { supabase, user } = await requireUser();
  const role = await getUserRole(supabase, user.id);

  return (
    <main className="mx-auto max-w-5xl px-6 py-12">
      <Link href="/" className="text-sm text-blue-700">
        ← Beranda
      </Link>
      <h1 className="mt-6 text-3xl font-bold">Dashboard peserta</h1>
      <p className="mt-2 text-slate-600">
        Masuk sebagai {user.email} ({role})
      </p>

      <div className="mt-8 grid gap-4 md:grid-cols-2">
        <Link
          href="/exams"
          className="rounded-2xl border bg-white p-6 transition hover:border-blue-400"
        >
          <h2 className="font-semibold">Paket ujian</h2>
          <p className="mt-2 text-sm text-slate-500">
            Lihat paket terbit dan mulai simulasi asesmen berwaktu.
          </p>
        </Link>
        <Link
          href="/results"
          className="rounded-2xl border bg-white p-6 transition hover:border-blue-400"
        >
          <h2 className="font-semibold">Riwayat & hasil ujian</h2>
          <p className="mt-2 text-sm text-slate-500">
            Periksa skor per kategori dan pembahasan soal setelah selesai.
          </p>
        </Link>
      </div>

      {role === "admin" && (
        <section className="mt-10">
          <h2 className="text-lg font-semibold">Panel Administrator</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <Link
              href="/admin/questions"
              className="rounded-2xl border bg-white p-5 transition hover:border-blue-400"
            >
              <h3 className="font-semibold">Bank soal</h3>
              <p className="mt-1 text-sm text-slate-500">
                Kategori, soal, verifikasi, dan impor CSV.
              </p>
            </Link>
            <Link
              href="/admin/packages"
              className="rounded-2xl border bg-white p-5 transition hover:border-blue-400"
            >
              <h3 className="font-semibold">Paket ujian</h3>
              <p className="mt-1 text-sm text-slate-500">
                Komposisi soal, durasi, versi, dan publikasi.
              </p>
            </Link>
            <Link
              href="/admin/users"
              className="rounded-2xl border bg-white p-5 transition hover:border-blue-400"
            >
              <h3 className="font-semibold">Pengguna internal</h3>
              <p className="mt-1 text-sm text-slate-500">
                Undangan akun dan pengelolaan role.
              </p>
            </Link>
          </div>
        </section>
      )}
    </main>
  );
}
