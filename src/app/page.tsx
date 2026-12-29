import { createClient } from "@/lib/supabase/server";
import Link from "next/link";

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: todos, error: todoError } = await supabase
    .from("todos")
    .select("title")
    .limit(1);

  return (
    <main className="mx-auto max-w-5xl px-6 py-12">
      <Link href="/" className="text-sm text-blue-700">← Beranda</Link>
      <h1 className="mt-6 text-3xl font-bold">Dashboard peserta</h1>
      <p className="mt-2 text-slate-600">
        {user ? `Masuk sebagai ${user.email}` : <>Anda belum login. <Link href="/login" className="text-blue-700 underline">Masuk ke akun Anda</Link>.</>}
      </p>
      <section className="mt-6 rounded-2xl border bg-white p-6" aria-live="polite">
        <h2 className="font-semibold">Koneksi Supabase</h2>
        {todoError ? (
          <p className="mt-2 text-sm text-red-700">Belum bisa membaca data: {todoError.message}</p>
        ) : todos?.length ? (
          <p className="mt-2 text-sm text-slate-600">Berhasil membaca dari database: {todos[0].title}</p>
        ) : (
          <p className="mt-2 text-sm text-slate-600">Belum ada baris uji di database.</p>
        )}
      </section>
      <div className="mt-8 grid gap-4 md:grid-cols-3">
        {["Paket try out","Riwayat ujian","Perkembangan skor"].map(x => <div key={x} className="rounded-2xl border bg-white p-6 font-semibold">{x}<p className="mt-2 text-sm font-normal text-slate-500">Modul tahap berikutnya</p></div>)}
      </div>
    </main>
  );
}
