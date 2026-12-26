import { createClient } from "@/lib/supabase/server";
import Link from "next/link";

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  return (
    <main className="mx-auto max-w-5xl px-6 py-12">
      <Link href="/" className="text-sm text-blue-700">← Beranda</Link>
      <h1 className="mt-6 text-3xl font-bold">Dashboard peserta</h1>
      <p className="mt-2 text-slate-600">{user ? `Masuk sebagai ${user.email}` : "Anda belum login. Hubungkan halaman login dengan Supabase Auth untuk mengakses fitur peserta."}</p>
      <div className="mt-8 grid gap-4 md:grid-cols-3">
        {["Paket try out","Riwayat ujian","Perkembangan skor"].map(x => <div key={x} className="rounded-2xl border bg-white p-6 font-semibold">{x}<p className="mt-2 text-sm font-normal text-slate-500">Modul tahap berikutnya</p></div>)}
      </div>
    </main>
  );
}
