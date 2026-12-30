import { createClient } from "@/lib/supabase/server";
import Link from "next/link";

export default async function HomePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <main className="mx-auto max-w-4xl px-6 py-20">
      <h1 className="text-4xl font-bold tracking-tight">Learning Hub</h1>
      <p className="mt-4 max-w-2xl text-slate-600">
        LMS internal dan simulasi asesmen untuk pengelolaan bank soal, paket ujian,
        pengerjaan berwaktu, serta evaluasi hasil.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        {user ? (
          <Link
            href="/dashboard"
            className="rounded-xl bg-blue-700 px-5 py-3 text-sm font-semibold text-white"
          >
            Buka dashboard
          </Link>
        ) : (
          <Link
            href="/login"
            className="rounded-xl bg-blue-700 px-5 py-3 text-sm font-semibold text-white"
          >
            Masuk
          </Link>
        )}
      </div>
    </main>
  );
}
