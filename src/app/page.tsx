import { createClient } from "@/lib/supabase/server";
import Link from "next/link";

export default async function HomePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <main className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white p-10 shadow-2xs">
        <span className="inline-block rounded-full border border-indigo-100 bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
          LMS Internal
        </span>
        <h1 className="mt-4 text-4xl font-bold tracking-tight text-slate-900">
          Learning Hub
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600 lg:text-base">
          Platform pembelajaran dan simulasi asesmen CAT internal untuk pengelolaan bank soal,
          verifikasi human-in-the-loop, penyusunan paket ujian, pengerjaan berwaktu, serta
          evaluasi hasil per kategori.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          {user ? (
            <Link
              href="/dashboard"
              className="rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700"
            >
              Buka Dashboard →
            </Link>
          ) : (
            <Link
              href="/login"
              className="rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700"
            >
              Masuk ke Learning Hub →
            </Link>
          )}
        </div>
      </main>
    </div>
  );
}
