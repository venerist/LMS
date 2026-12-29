"use client";

import { type FormEvent, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage("");
    try {
      const { error } = await createClient().auth.updateUser({ password });
      if (error) setMessage("Password tidak dapat diperbarui. Buka tautan pemulihan terbaru lalu coba lagi.");
      else window.location.assign("/dashboard");
    } catch {
      setMessage("Tidak dapat terhubung ke Supabase. Coba lagi sebentar.");
    } finally {
      setPending(false);
    }
  }

  return <main className="mx-auto max-w-md px-6 py-20">
    <h1 className="text-3xl font-bold">Buat password baru</h1>
    <form onSubmit={submit} className="mt-8 space-y-4">
      <label className="block space-y-1 text-sm font-medium"><span>Password baru (minimal 8 karakter)</span><input className="w-full rounded-xl border bg-white p-3" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={e => setPassword(e.target.value)} /></label>
      <button disabled={pending} className="w-full rounded-xl bg-blue-700 p-3 font-semibold text-white disabled:opacity-60">{pending ? "Menyimpan..." : "Simpan password"}</button>
    </form>
    {message && <p className="mt-4 text-sm" role="status">{message}</p>}
  </main>;
}
