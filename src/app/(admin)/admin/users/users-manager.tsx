"use client";

import { useEffect, useState, type FormEvent } from "react";

type InternalUser = {
  user_id: string;
  role: "student" | "admin";
  display_name: string | null;
  created_at: string;
};

export default function InternalUsersManager() {
  const [users, setUsers] = useState<InternalUser[]>([]);
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [busy, setBusy] = useState(false);

  async function loadUsers() {
    const response = await fetch("/api/admin/users?page=1&pageSize=100", { cache: "no-store" });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error ?? "Daftar pengguna gagal dimuat");
    setUsers(body.items ?? []);
  }

  useEffect(() => {
    void loadUsers().catch((error) => {
      setIsError(true);
      setMessage(error instanceof Error ? error.message : "Gagal memuat pengguna");
    });
  }, []);

  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setIsError(false);
    try {
      const response = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error ?? "Undangan gagal dikirim");
      setEmail("");
      await loadUsers();
      setMessage("Undangan terkirim. Akun diberi akses sebagai student.");
    } catch (error) {
      setIsError(true);
      setMessage(error instanceof Error ? error.message : "Undangan gagal dikirim");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {message && (
        <p
          role="status"
          className={`rounded-xl border p-3.5 text-xs font-medium ${
            isError
              ? "border-rose-200 bg-rose-50 text-rose-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {message}
        </p>
      )}

      <form
        onSubmit={(e) => void invite(e)}
        className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:flex-row sm:items-end"
      >
        <label className="flex-1 text-xs font-bold text-slate-700">
          Email Anggota Baru
          <input
            required
            type="email"
            placeholder="nama@contoh.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="mt-1.5 block w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </label>
        <button
          type="submit"
          disabled={busy}
          className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
        >
          {busy ? "Mengirim..." : "Undang Anggota"}
        </button>
      </form>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-sm font-bold text-slate-900">
            Anggota yang Disetujui ({users.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-4 py-3">Nama</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Ditambahkan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((user) => (
                <tr key={user.user_id} className="hover:bg-slate-50">
                  <td className="px-4 py-3.5 text-sm text-slate-800">
                    {user.display_name ?? "—"}
                  </td>
                  <td className="px-4 py-3.5">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                        user.role === "admin"
                          ? "border-indigo-200 bg-indigo-50 text-indigo-700"
                          : "border-slate-200 bg-slate-100 text-slate-600"
                      }`}
                    >
                      {user.role}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-xs text-slate-600">
                    {new Date(user.created_at).toLocaleDateString("id-ID")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {users.length === 0 && (
            <p className="p-8 text-center text-sm text-slate-500">
              Belum ada akun yang disetujui.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
