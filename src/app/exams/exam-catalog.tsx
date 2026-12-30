"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type ExamPackage = {
  id: string;
  title: string;
  description: string | null;
  duration_seconds: number;
  show_explanation_after_submit?: boolean;
};

export default function ExamCatalog() {
  const [packages, setPackages] = useState<ExamPackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");

  useEffect(() => {
    void fetch("/api/exams")
      .then(async (response) => {
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.error ?? "Paket ujian gagal dimuat");
        setPackages(body.packages ?? []);
      })
      .catch((reason) =>
        setError(reason instanceof Error ? reason.message : "Paket ujian gagal dimuat")
      )
      .finally(() => setLoading(false));
  }, []);

  async function start(pkg: ExamPackage) {
    setBusyId(pkg.id);
    setError("");
    try {
      const response = await fetch(`/api/exams/${encodeURIComponent(pkg.id)}/start`, {
        method: "POST",
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error ?? "Ujian tidak dapat dimulai");
      window.location.assign(
        `/exams/${encodeURIComponent(pkg.id)}?attemptId=${encodeURIComponent(body.attempt.id)}`
      );
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Ujian tidak dapat dimulai");
    } finally {
      setBusyId("");
    }
  }

  return (
    <section className="space-y-4">
      {error && (
        <p
          role="status"
          className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-medium text-rose-700"
        >
          {error}
        </p>
      )}

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white p-6"
            />
          ))}
        </div>
      ) : packages.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-600">
            Belum ada paket ujian yang diterbitkan.
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Hubungi administrator untuk menerbitkan paket try out baru.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {packages.map((pkg) => (
            <article
              key={pkg.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs transition hover:border-indigo-300"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-indigo-100 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                    ⏱ {Math.ceil(pkg.duration_seconds / 60)} menit
                  </span>
                  {pkg.show_explanation_after_submit && (
                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                      + Pembahasan
                    </span>
                  )}
                </div>
                <h2 className="mt-3 text-lg font-bold text-slate-900">{pkg.title}</h2>
                {pkg.description && (
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{pkg.description}</p>
                )}
              </div>

              <div className="mt-6 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  disabled={busyId === pkg.id}
                  onClick={() => void start(pkg)}
                  className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
                >
                  {busyId === pkg.id ? "Memulai sesi..." : "Mulai Ujian →"}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <div className="pt-2">
        <Link href="/results" className="text-xs font-semibold text-indigo-600 hover:underline">
          Lihat riwayat hasil ujian →
        </Link>
      </div>
    </section>
  );
}
