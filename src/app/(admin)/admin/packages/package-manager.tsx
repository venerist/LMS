"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export type PublishedQuestionChoice = {
  id: string;
  subject_code: "GENERAL" | "LOGIC" | "PRACTICAL" | string;
  question_text: string;
  source_file: string | null;
  source_number: string | null;
};

export type AdminExamPackage = {
  id: string;
  title: string;
  description: string | null;
  duration_seconds: number;
  status: "draft" | "published" | "archived";
  show_explanation_after_submit: boolean;
  question_ids: string[];
  version_number?: number | null;
};

const SUBJ_SHORT: Record<string, { label: string; badge: string }> = {
  GENERAL: { label: "TWK", badge: "bg-blue-50 text-blue-700 border-blue-200" },
  LOGIC: { label: "TIU", badge: "bg-purple-50 text-purple-700 border-purple-200" },
  PRACTICAL: { label: "TKP", badge: "bg-indigo-50 text-indigo-700 border-indigo-200" },
};

export function AdminPackageComposer({
  initialPackages,
  availableQuestions,
}: {
  initialPackages: AdminExamPackage[];
  availableQuestions: PublishedQuestionChoice[];
}) {
  const router = useRouter();

  const [selectedPkgId, setSelectedPkgId] = useState<string | "NEW">(
    initialPackages[0]?.id ?? "NEW"
  );

  const initialTemplate = useMemo(() => {
    if (selectedPkgId === "NEW") {
      return {
        title: "",
        description: "",
        durationMinutes: 100,
        showExplanation: true,
        questionIds: [] as string[],
      };
    }
    const found = initialPackages.find((p) => p.id === selectedPkgId);
    return {
      title: found?.title ?? "",
      description: found?.description ?? "",
      durationMinutes: Math.round((found?.duration_seconds ?? 6000) / 60),
      showExplanation: found?.show_explanation_after_submit ?? true,
      questionIds: found?.question_ids ?? [],
    };
  }, [selectedPkgId, initialPackages]);

  const [title, setTitle] = useState(initialTemplate.title);
  const [description, setDescription] = useState(initialTemplate.description);
  const [durationMinutes, setDurationMinutes] = useState(initialTemplate.durationMinutes);
  const [showExplanation, setShowExplanation] = useState(initialTemplate.showExplanation);
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<string[]>(
    initialTemplate.questionIds
  );

  const [bankFilterSubj, setBankFilterSubj] = useState<string>("ALL");
  const [bankSearch, setBankSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSelectPackage = (id: string | "NEW") => {
    setSelectedPkgId(id);
    setErrorMsg(null);
    setSuccessMsg(null);
    if (id === "NEW") {
      setTitle("");
      setDescription("");
      setDurationMinutes(100);
      setShowExplanation(true);
      setSelectedQuestionIds([]);
      return;
    }
    const found = initialPackages.find((p) => p.id === id);
    if (found) {
      setTitle(found.title);
      setDescription(found.description ?? "");
      setDurationMinutes(Math.round(found.duration_seconds / 60));
      setShowExplanation(found.show_explanation_after_submit);
      setSelectedQuestionIds(found.question_ids);
    }
  };

  const questionMap = useMemo(() => {
    const map = new Map<string, PublishedQuestionChoice>();
    for (const q of availableQuestions) map.set(q.id, q);
    return map;
  }, [availableQuestions]);

  const composition = useMemo(() => {
    let twk = 0;
    let tiu = 0;
    let tkp = 0;
    for (const qId of selectedQuestionIds) {
      const q = questionMap.get(qId);
      if (q?.subject_code === "GENERAL") twk++;
      else if (q?.subject_code === "LOGIC") tiu++;
      else if (q?.subject_code === "PRACTICAL") tkp++;
    }
    return { total: selectedQuestionIds.length, twk, tiu, tkp };
  }, [selectedQuestionIds, questionMap]);

  const unselectedBank = useMemo(() => {
    const chosen = new Set(selectedQuestionIds);
    const qLower = bankSearch.trim().toLowerCase();
    return availableQuestions.filter((q) => {
      if (chosen.has(q.id)) return false;
      if (bankFilterSubj !== "ALL" && q.subject_code !== bankFilterSubj) return false;
      if (qLower) {
        const text = `${q.question_text} ${q.source_file ?? ""} ${q.source_number ?? ""}`.toLowerCase();
        if (!text.includes(qLower)) return false;
      }
      return true;
    });
  }, [availableQuestions, selectedQuestionIds, bankFilterSubj, bankSearch]);

  const moveQuestion = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= selectedQuestionIds.length) return;
    const copy = [...selectedQuestionIds];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    setSelectedQuestionIds(copy);
  };

  const handleAutoOrderSkd = () => {
    const rank: Record<string, number> = { GENERAL: 1, LOGIC: 2, PRACTICAL: 3 };
    const sorted = [...selectedQuestionIds].sort((a, b) => {
      const ra = rank[questionMap.get(a)?.subject_code ?? ""] ?? 9;
      const rb = rank[questionMap.get(b)?.subject_code ?? ""] ?? 9;
      return ra - rb;
    });
    setSelectedQuestionIds(sorted);
  };

  const handleSaveOrPublish = async (publishNow: boolean) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (title.trim().length < 3) {
      setErrorMsg("Judul paket minimal 3 karakter.");
      return;
    }
    if (!Number.isFinite(durationMinutes) || durationMinutes < 1 || durationMinutes > 240) {
      setErrorMsg("Durasi ujian harus di antara 1 sampai 240 menit.");
      return;
    }
    if (publishNow && selectedQuestionIds.length === 0) {
      setErrorMsg("Tambahkan minimal 1 soal terverifikasi sebelum menerbitkan paket.");
      return;
    }

    setSaving(true);
    try {
      const isNew = selectedPkgId === "NEW";
      const url = isNew
        ? "/api/admin/packages"
        : `/api/admin/packages/${encodeURIComponent(selectedPkgId)}`;
      const method = isNew ? "POST" : "PUT";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim() || null,
          duration_seconds: Math.round(durationMinutes * 60),
          show_explanation_after_submit: showExplanation,
          status: publishNow ? "published" : "draft",
          questions: selectedQuestionIds.map((question_id, index) => ({
            question_id,
            position: index + 1,
          })),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Gagal menyimpan paket ujian.");
      }

      if (isNew && data.package?.id) {
        setSelectedPkgId(data.package.id as string);
      }
      setSuccessMsg(
        publishNow
          ? "Versi paket baru berhasil diterbitkan."
          : "Draft paket berhasil disimpan."
      );
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Terjadi kesalahan server.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 p-6 lg:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-indigo-600">
          <Link href="/dashboard" className="hover:underline">
            ← Dashboard
          </Link>
          <Link href="/admin/questions" className="hover:underline">
            Bank Soal
          </Link>
          <Link href="/admin/users" className="hover:underline">
            Pengguna Internal
          </Link>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">Admin / Paket Try Out</p>
            <h1 className="text-2xl font-bold text-slate-900 mt-1">
              Penyusun Paket Ujian & Versi Snapshot
            </h1>
          </div>
          <button
            type="button"
            onClick={() => handleSelectPackage("NEW")}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition"
          >
            + Buat Paket Baru
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <aside className="lg:col-span-3 bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 px-2 mb-2">
              Daftar Paket ({initialPackages.length})
            </h2>
            {initialPackages.map((pkg) => {
              const active = selectedPkgId === pkg.id;
              return (
                <button
                  key={pkg.id}
                  type="button"
                  onClick={() => handleSelectPackage(pkg.id)}
                  className={`w-full text-left p-3 rounded-xl border transition ${
                    active
                      ? "border-indigo-600 bg-indigo-50/70"
                      : "border-slate-100 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-slate-900 truncate">
                      {pkg.title}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        pkg.status === "published"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {pkg.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    {pkg.question_ids.length} Soal • {Math.round(pkg.duration_seconds / 60)} Menit
                    {pkg.version_number ? ` • v${pkg.version_number}` : ""}
                  </p>
                </button>
              );
            })}

            {initialPackages.length === 0 && (
              <p className="text-xs text-slate-400 px-2 py-4">
                Belum ada paket ujian. Buat paket pertama Anda di panel kanan.
              </p>
            )}
          </aside>

          <section className="lg:col-span-9 space-y-6">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-2xs space-y-4">
              {errorMsg && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
                  {errorMsg}
                </div>
              )}
              {successMsg && (
                <div
                  role="status"
                  className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800"
                >
                  {successMsg}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Judul Paket Try Out
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Contoh: Try Out SKD CPNS Paket 01"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Durasi (Menit)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={240}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Deskripsi Singkat (Opsional)
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Standar komposisi 30 TWK, 35 TIU, 45 TKP..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100">
                <label className="inline-flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showExplanation}
                    onChange={(e) => setShowExplanation(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-indigo-600"
                  />
                  <span>Tampilkan kunci & pembahasan setelah peserta submit ujian</span>
                </label>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => void handleSaveOrPublish(false)}
                    disabled={saving}
                    className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
                  >
                    Simpan Draft
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSaveOrPublish(true)}
                    disabled={saving}
                    className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition disabled:opacity-50"
                  >
                    {saving ? "Memproses..." : "Terbitkan Versi Paket"}
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs flex flex-col">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <h3 className="font-bold text-sm text-slate-900">
                      Komposisi Soal ({composition.total})
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      TWK: <strong>{composition.twk}</strong> (target 30) • TIU:{" "}
                      <strong>{composition.tiu}</strong> (35) • TKP:{" "}
                      <strong>{composition.tkp}</strong> (45)
                    </p>
                  </div>
                  {selectedQuestionIds.length > 1 && (
                    <button
                      type="button"
                      onClick={handleAutoOrderSkd}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-slate-700"
                    >
                      Urutkan TWK→TIU→TKP
                    </button>
                  )}
                </div>

                <div className="mt-3 space-y-2 max-h-[420px] overflow-y-auto pr-1">
                  {selectedQuestionIds.map((qId, idx) => {
                    const q = questionMap.get(qId);
                    const meta = SUBJ_SHORT[q?.subject_code ?? ""] ?? {
                      label: q?.subject_code ?? "?",
                      badge: "bg-slate-100 text-slate-700 border-slate-200",
                    };
                    return (
                      <div
                        key={qId}
                        className="p-3 rounded-xl border border-slate-200 bg-slate-50/60 flex items-start justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-mono font-bold text-slate-500">
                              #{idx + 1}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border ${meta.badge}`}
                            >
                              {meta.label}
                            </span>
                          </div>
                          <p className="text-xs text-slate-800 line-clamp-2 mt-1">
                            {q?.question_text ?? qId}
                          </p>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => moveQuestion(idx, -1)}
                            className="px-1.5 py-1 rounded bg-white border border-slate-200 text-xs hover:bg-slate-100"
                            title="Naikkan urutan"
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            onClick={() => moveQuestion(idx, 1)}
                            className="px-1.5 py-1 rounded bg-white border border-slate-200 text-xs hover:bg-slate-100"
                            title="Turunkan urutan"
                          >
                            ↓
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedQuestionIds((prev) => prev.filter((id) => id !== qId))
                            }
                            className="px-1.5 py-1 rounded bg-rose-50 border border-rose-200 text-rose-700 text-xs hover:bg-rose-100"
                            title="Hapus dari paket"
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {selectedQuestionIds.length === 0 && (
                    <p className="py-12 text-center text-xs text-slate-400">
                      Klik tombol <strong>+ Tambah</strong> pada daftar bank soal di sebelah kanan.
                    </p>
                  )}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs flex flex-col">
                <div className="pb-3 border-b border-slate-100 space-y-2">
                  <h3 className="font-bold text-sm text-slate-900">
                    Bank Soal Siap Pakai ({unselectedBank.length})
                  </h3>
                  <div className="flex gap-2">
                    <input
                      type="search"
                      value={bankSearch}
                      onChange={(e) => setBankSearch(e.target.value)}
                      placeholder="Cari soal..."
                      className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                    />
                    <select
                      value={bankFilterSubj}
                      onChange={(e) => setBankFilterSubj(e.target.value)}
                      className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
                    >
                      <option value="ALL">Semua</option>
                      <option value="GENERAL">TWK</option>
                      <option value="LOGIC">TIU</option>
                      <option value="PRACTICAL">TKP</option>
                    </select>
                  </div>
                </div>

                <div className="mt-3 space-y-2 max-h-[420px] overflow-y-auto pr-1">
                  {unselectedBank.map((q) => {
                    const meta = SUBJ_SHORT[q.subject_code] ?? {
                      label: q.subject_code,
                      badge: "bg-slate-100 text-slate-700 border-slate-200",
                    };
                    return (
                      <div
                        key={q.id}
                        className="p-3 rounded-xl border border-slate-200 hover:border-slate-300 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border ${meta.badge}`}
                            >
                              {meta.label}
                            </span>
                            {q.source_file && (
                              <span className="text-[11px] font-mono text-slate-400 truncate">
                                {q.source_file} #{q.source_number ?? "-"}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-800 line-clamp-2 mt-1">
                            {q.question_text}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => setSelectedQuestionIds((prev) => [...prev, q.id])}
                          className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold shrink-0"
                        >
                          + Tambah
                        </button>
                      </div>
                    );
                  })}

                  {unselectedBank.length === 0 && (
                    <p className="py-12 text-center text-xs text-slate-400">
                      Belum ada soal berstatus <strong>Published</strong> yang tersisa. Verifikasi &
                      publish soal dari menu Bank Soal terlebih dahulu.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

export default AdminPackageComposer;
