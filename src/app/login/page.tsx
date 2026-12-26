"use client";

import { FormEvent, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setMessage(error ? "Login gagal. Periksa email dan password." : "Berhasil login. Silakan buka dashboard.");
  }

  return (
    <main className="mx-auto max-w-md px-6 py-20">
      <h1 className="text-3xl font-bold">Masuk Learning Hub</h1>
      <form onSubmit={submit} className="mt-8 space-y-4">
        <input className="w-full rounded-xl border bg-white p-3" type="email" required placeholder="Email" value={email} onChange={e=>setEmail(e.target.value)} />
        <input className="w-full rounded-xl border bg-white p-3" type="password" required placeholder="Password" value={password} onChange={e=>setPassword(e.target.value)} />
        <button className="w-full rounded-xl bg-blue-700 p-3 font-semibold text-white">Masuk</button>
      </form>
      {message && <p className="mt-4 text-sm">{message}</p>}
    </main>
  );
}
