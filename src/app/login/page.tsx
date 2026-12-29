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
    <main className="mx-auto max-w-md px-6 py-20">
      <h1 className="text-3xl font-bold">Masuk Learning Hub</h1>
      <form onSubmit={submit} className="mt-8 space-y-4">
        <label className="block space-y-1 text-sm font-medium">
          <span>Email</span>
          <input className="w-full rounded-xl border bg-white p-3" type="email" autoComplete="email" required placeholder="Email" value={email} onChange={event => setEmail(event.target.value)} />
        </label>
        <label className="block space-y-1 text-sm font-medium">
          <span>Password</span>
          <input className="w-full rounded-xl border bg-white p-3" type="password" autoComplete="current-password" required placeholder="Password" value={password} onChange={event => setPassword(event.target.value)} />
        </label>
        <button disabled={isSubmitting} className="w-full rounded-xl bg-blue-700 p-3 font-semibold text-white disabled:opacity-60">
          {isSubmitting ? "Memeriksa..." : "Masuk"}
        </button>
      </form>
      <div className="mt-5 flex justify-between text-sm">
        <Link href="/forgot-password" className="text-blue-700 underline">Lupa password?</Link>
      </div>
      {message && <p className="mt-4 text-sm" role="status">{message}</p>}
    </main>
  );
}
