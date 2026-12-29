"use client";

import Link from "next/link";
import { type FormEvent, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage("");
    try {
      const { error } = await createClient().auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
      });
      setMessage(error ? "Permintaan gagal. Periksa email lalu coba lagi." : "Jika akun cocok, tautan pemulihan akan dikirim ke email Anda.");
    } catch {
      setMessage("Tidak dapat terhubung ke Supabase. Coba lagi sebentar.");
    } finally {
      setPending(false);
    }
  }

  return <main className="mx-auto max-w-md px-6 py-20">
    <h1 className="text-3xl font-bold">Reset password</h1>
    <p className="mt-2 text-slate-600">Kami akan mengirim tautan pemulihan ke email akun Anda.</p>
    <form onSubmit={submit} className="mt-8 space-y-4">
      <label className="block space-y-1 text-sm font-medium"><span>Email</span><input className="w-full rounded-xl border bg-white p-3" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>
      <button disabled={pending} className="w-full rounded-xl bg-blue-700 p-3 font-semibold text-white disabled:opacity-60">{pending ? "Mengirim..." : "Kirim tautan"}</button>
    </form>
    {message && <p className="mt-4 text-sm" role="status">{message}</p>}
    <Link href="/login" className="mt-5 inline-block text-sm text-blue-700 underline">Kembali ke login</Link>
  </main>;
}
