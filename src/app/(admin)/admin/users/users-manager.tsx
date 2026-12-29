"use client";

import { useEffect, useState, type FormEvent } from "react";

type InternalUser = { user_id: string; role: "student" | "admin"; display_name: string | null; created_at: string };

export default function InternalUsersManager() {
  const [users, setUsers] = useState<InternalUser[]>([]);
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function loadUsers() {
    const response = await fetch("/api/admin/users?page=1&pageSize=100", { cache: "no-store" });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error ?? "Daftar pengguna gagal dimuat");
    setUsers(body.items);
  }

  useEffect(() => { void loadUsers().catch(error => setMessage(error instanceof Error ? error.message : "Gagal memuat pengguna")); }, []);

  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/admin/users", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Undangan gagal dikirim");
      setEmail(""); await loadUsers(); setMessage("Undangan terkirim. Akun diberi akses sebagai student.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Undangan gagal dikirim"); }
    finally { setBusy(false); }
  }

  return <div className="mt-8 space-y-8">
    {message && <p role="status" className="rounded-lg border bg-white p-3 text-sm">{message}</p>}
    <form onSubmit={invite} className="flex flex-col gap-3 rounded-2xl border bg-white p-5 sm:flex-row">
      <label className="flex-1 text-sm font-medium">Email anggota<input required type="email" value={email} onChange={event => setEmail(event.target.value)} className="mt-1 block w-full rounded-lg border p-2" /></label>
      <button disabled={busy} className="self-end rounded-lg bg-blue-700 px-5 py-2 font-semibold text-white disabled:opacity-60">{busy ? "Mengirim…" : "Undang anggota"}</button>
    </form>
    <section className="overflow-hidden rounded-2xl border bg-white"><h2 className="p-5 text-lg font-semibold">Anggota yang disetujui</h2><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-y bg-slate-50"><tr><th className="px-4 py-3">Nama</th><th className="px-4 py-3">Role</th><th className="px-4 py-3">Ditambahkan</th></tr></thead><tbody>{users.map(user => <tr key={user.user_id} className="border-b"><td className="px-4 py-3">{user.display_name ?? "—"}</td><td className="px-4 py-3">{user.role}</td><td className="px-4 py-3">{new Date(user.created_at).toLocaleDateString("id-ID")}</td></tr>)}</tbody></table>{users.length === 0 && <p className="p-5 text-sm text-slate-500">Belum ada akun disetujui.</p>}</div></section>
  </div>;
}
