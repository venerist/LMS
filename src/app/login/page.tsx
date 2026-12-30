"use client";

import { type FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSubmitting(true);
    setMessage("");

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        setMessage("Login gagal. Periksa email dan password.");
        return;
      }

      router.replace("/dashboard");
      router.refresh();
    } catch {
      setMessage("Tidak dapat terhubung ke Supabase. Coba lagi sebentar.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <main className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-2xs">
        <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
          LMS Internal
        </p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Masuk Learning Hub</h1>
        <p className="mt-1 text-xs text-slate-500">
          Akses khusus pengguna internal yang telah disetujui administrator.
        </p>

        <form onSubmit={submit} className="mt-6 space-y-4">
          <label className="block space-y-1.5 text-xs font-bold text-slate-700">
            <span>Email</span>
            <input
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal focus:outline-none focus:ring-2 focus:ring-indigo-500"
              type="email"
              autoComplete="email"
              required
              placeholder="nama@contoh.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <label className="block space-y-1.5 text-xs font-bold text-slate-700">
            <span>Password</span>
            <input
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-normal focus:outline-none focus:ring-2 focus:ring-indigo-500"
              type="password"
              autoComplete="current-password"
              required
              placeholder="Password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          <button
            disabled={isSubmitting}
            className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
          >
            {isSubmitting ? "Memeriksa..." : "Masuk"}
          </button>
        </form>

        {message && (
          <p
            className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700"
            role="status"
          >
            {message}
          </p>
        )}

        <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-xs">
          <Link href="/" className="text-slate-500 hover:text-slate-800">
            ← Beranda
          </Link>
          <Link href="/forgot-password" className="font-medium text-indigo-600 hover:underline">
            Lupa password?
          </Link>
        </div>
      </main>
    </div>
  );
}
