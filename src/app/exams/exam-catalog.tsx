"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type ExamPackage = { id: string; title: string; description: string | null; duration_seconds: number };

export default function ExamCatalog() {
  const [packages, setPackages] = useState<ExamPackage[]>([]);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");

  useEffect(() => {
    void fetch("/api/exams").then(async response => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Paket ujian gagal dimuat");
      setPackages(body.packages);
    }).catch(reason => setError(reason instanceof Error ? reason.message : "Paket ujian gagal dimuat"));
  }, []);

  async function start(pkg: ExamPackage) {
    setBusyId(pkg.id); setError("");
    try {
      const response = await fetch(`/api/exams/${pkg.id}/start`, { method: "POST" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Ujian tidak dapat dimulai");
      window.location.assign(`/exams/${pkg.id}?attemptId=${encodeURIComponent(body.attempt.id)}`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Ujian tidak dapat dimulai"); }
    finally { setBusyId(""); }
  }

  return <section className="mt-8">
    {error && <p role="status" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {packages.length === 0 ? <p className="rounded-2xl border bg-white p-6 text-slate-600">Belum ada paket ujian yang diterbitkan.</p> : <div className="grid gap-4 md:grid-cols-2">{packages.map(pkg => <article key={pkg.id} className="rounded-2xl border bg-white p-6">
      <h2 className="text-xl font-semibold">{pkg.title}</h2>
      {pkg.description && <p className="mt-2 text-sm text-slate-600">{pkg.description}</p>}
      <p className="mt-4 text-sm text-slate-500">Durasi: {Math.ceil(pkg.duration_seconds / 60)} menit</p>
      <button disabled={busyId === pkg.id} onClick={() => void start(pkg)} className="mt-5 rounded-xl bg-blue-700 px-4 py-2 font-semibold text-white disabled:opacity-60">{busyId === pkg.id ? "Memulai…" : "Mulai ujian"}</button>
    </article>)}</div>}
    <Link href="/results" className="mt-6 inline-block text-sm text-blue-700 underline">Riwayat hasil</Link>
  </section>;
}
