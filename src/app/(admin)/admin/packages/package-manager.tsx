"use client";

import { type FormEvent, useState } from "react";

type Package = { id: string; title: string; description: string | null; duration_seconds: number; status: "draft" | "published" | "archived" };
type Question = { id: string; question_text: string; points: number };

export default function PackageManager({ initialPackages, publishedQuestions }: { initialPackages: Package[]; publishedQuestions: Question[] }) {
  const [packages, setPackages] = useState(initialPackages);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [duration, setDuration] = useState("100");
  const [showExplanation, setShowExplanation] = useState(false);
  const [status, setStatus] = useState<Package["status"]>("draft");
  const [questionIds, setQuestionIds] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function request(path: string, init?: RequestInit) {
    const response = await fetch(path, { ...init, headers: { "content-type": "application/json" } });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error ?? "Permintaan gagal");
    return body;
  }

  function clearForm() { setEditingId(null); setTitle(""); setDescription(""); setDuration("100"); setShowExplanation(false); setStatus("draft"); setQuestionIds([]); }

  async function editPackage(id: string) {
    setBusy(true); setMessage("");
    try {
      const { package: pkg } = await request(`/api/admin/packages/${id}`);
      setEditingId(id); setTitle(pkg.title); setDescription(pkg.description ?? ""); setDuration(String(pkg.duration_seconds / 60)); setShowExplanation(pkg.show_explanation_after_submit); setStatus(pkg.status); setQuestionIds(pkg.questions.map((question: { question_id: string }) => question.question_id));
      document.getElementById("package-form")?.scrollIntoView({ behavior: "smooth" });
    } catch (error) { setMessage(error instanceof Error ? error.message : "Gagal membuka paket"); }
    finally { setBusy(false); }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      const payload = { title, description: description || null, duration_seconds: Math.round(Number(duration) * 60), show_explanation_after_submit: showExplanation, status, questions: questionIds.map((question_id, index) => ({ question_id, position: index + 1 })) };
      await request(editingId ? `/api/admin/packages/${editingId}` : "/api/admin/packages", { method: editingId ? "PUT" : "POST", body: JSON.stringify(payload) });
      const refreshed = await request("/api/admin/packages?page=1&pageSize=50"); setPackages(refreshed.items); clearForm(); setMessage("Paket tersimpan.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Gagal menyimpan paket"); }
    finally { setBusy(false); }
  }

  return <div className="mt-8 space-y-8">
    {message && <p role="status" className="rounded-lg border bg-white p-3 text-sm">{message}</p>}
    <form id="package-form" onSubmit={save} className="rounded-2xl border bg-white p-5">
      <div className="flex items-center justify-between"><h2 className="text-lg font-semibold">{editingId ? "Edit paket" : "Buat paket"}</h2>{editingId && <button type="button" onClick={clearForm} className="text-sm text-blue-700 underline">Batal edit</button>}</div>
      <div className="mt-4 grid gap-3 sm:grid-cols-3"><input required minLength={3} maxLength={200} value={title} onChange={event => setTitle(event.target.value)} placeholder="Judul paket" className="rounded-lg border p-2 sm:col-span-2" /><input type="number" required min="1" max="240" value={duration} onChange={event => setDuration(event.target.value)} aria-label="Durasi dalam menit" className="rounded-lg border p-2" /></div>
      <textarea maxLength={2000} value={description} onChange={event => setDescription(event.target.value)} placeholder="Deskripsi (opsional)" className="mt-3 min-h-20 w-full rounded-lg border p-3" />
      <div className="mt-3 flex flex-wrap gap-5 text-sm"><label className="flex items-center gap-2"><input type="checkbox" checked={showExplanation} onChange={event => setShowExplanation(event.target.checked)} />Tampilkan pembahasan setelah ujian</label><select value={status} onChange={event => setStatus(event.target.value as Package["status"])} className="rounded-lg border p-2"><option value="draft">Draft</option><option value="published">Terbitkan</option><option value="archived">Arsip</option></select></div>
      <fieldset className="mt-5"><legend className="font-semibold">Komposisi soal ({questionIds.length})</legend><p className="mt-1 text-sm text-slate-500">Pilih soal sesuai urutan yang diinginkan.</p><div className="mt-3 max-h-72 space-y-2 overflow-y-auto rounded-lg border p-3">{publishedQuestions.map(question => { const order = questionIds.indexOf(question.id); return <label key={question.id} className="flex gap-3 text-sm"><input type="checkbox" checked={order >= 0} onChange={event => setQuestionIds(current => event.target.checked ? [...current, question.id] : current.filter(id => id !== question.id))} /><span className="w-7 shrink-0 font-semibold text-slate-500">{order >= 0 ? `${order + 1}.` : ""}</span><span className="line-clamp-2">{question.question_text}</span></label>; })}{publishedQuestions.length === 0 && <p className="text-sm text-slate-500">Terbitkan soal terlebih dahulu.</p>}</div></fieldset>
      <button disabled={busy} className="mt-4 rounded-lg bg-blue-700 px-5 py-2 font-semibold text-white">{busy ? "Menyimpan…" : "Simpan paket"}</button>
    </form>
    <section className="overflow-hidden rounded-2xl border bg-white"><h2 className="p-5 text-lg font-semibold">Paket tersimpan</h2><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-y bg-slate-50"><tr><th className="px-4 py-3">Judul</th><th className="px-4 py-3">Durasi</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Aksi</th></tr></thead><tbody>{packages.map(pkg => <tr key={pkg.id} className="border-b last:border-0"><td className="px-4 py-3">{pkg.title}</td><td className="px-4 py-3">{Math.round(pkg.duration_seconds / 60)} menit</td><td className="px-4 py-3">{pkg.status}</td><td className="px-4 py-3"><button disabled={busy} onClick={() => void editPackage(pkg.id)} className="text-blue-700 underline">Edit</button></td></tr>)}</tbody></table></div></section>
  </div>;
}
