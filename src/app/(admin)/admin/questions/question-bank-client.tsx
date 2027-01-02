"use client";

import React, { useState, useMemo, useEffect, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export type AdminQuestionOption = {
  id?: string;
  option_label: "A" | "B" | "C" | "D" | "E";
  option_text: string;
  option_weight: number | null;
};

export type AdminQuestionItem = {
  id: string;
  subject_id: string;
  subject_code: "GENERAL" | "LOGIC" | "PRACTICAL" | string;
  topic_id: string | null;
  question_text: string;
  question_image_path: string | null;
  question_image_url?: string | null;
  difficulty: number | null;
  points: number;
  status: "draft" | "published" | "archived";
  review_status: "BELUM DIVERIFIKASI" | "PERBAIKI" | "TERVERIFIKASI";
  review_note: string | null;
  source_file: string | null;
  source_number: string | null;
  correct_option_label: "A" | "B" | "C" | "D" | "E" | null;
  explanation: string | null;
  updated_at: string;
  options: AdminQuestionOption[];
};

export type SubjectItem = {
  id: string;
  code: string;
  name: string;
};

export type PackageTargetItem = {
  id: string;
  title: string;
  status: "draft" | "published" | "archived";
  questionCount: number;
};

type TopicItem = {
  id: string;
  subject_id: string;
  name: string;
  slug: string;
};

type CsvImportPreviewResult = {
  dryRun: boolean;
  mode?: "strict" | "partial";
  format?: "standard" | "legacy";
  status?: "preview" | "completed" | "partial" | "rejected";
  importId?: string | null;
  totalRows?: number;
  validCount: number;
  invalidCount?: number;
  rejectedCount: number;
  duplicateCount: number;
  importedCount?: number;
  duplicates?: Array<{ rowNumber: number; reason: string }>;
  errors?: Array<{ rowNumber?: number; message: string }>;
  importedIds?: string[];
};

type ImportHistoryItem = {
  id: string;
  filename: string;
  import_mode: "strict" | "partial";
  status: "completed" | "partial" | "rejected" | "failed";
  total_rows: number;
  valid_rows: number;
  invalid_rows: number;
  duplicate_rows: number;
  imported_rows: number;
  error_report: Array<{ rowNumber?: number; message: string }>;
  duplicate_report: Array<{ rowNumber?: number; reason: string }>;
  created_at: string;
};

const LABELS: Array<"A" | "B" | "C" | "D" | "E"> = ["A", "B", "C", "D", "E"];

const CATEGORY_BADGE: Record<string, { short: string; full: string; color: string }> = {
  GENERAL: {
    short: "TWK",
    full: "TWK (Wawasan Kebangsaan)",
    color: "bg-blue-50 text-blue-700 border-blue-200",
  },
  LOGIC: {
    short: "TIU",
    full: "TIU (Intelegensia Umum)",
    color: "bg-purple-50 text-purple-700 border-purple-200",
  },
  PRACTICAL: {
    short: "TKP",
    full: "TKP (Karakteristik Pribadi)",
    color: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
};

const REVIEW_BADGE: Record<string, string> = {
  TERVERIFIKASI: "bg-emerald-50 text-emerald-700 border-emerald-200",
  PERBAIKI: "bg-amber-50 text-amber-800 border-amber-300",
  "BELUM DIVERIFIKASI": "bg-slate-100 text-slate-600 border-slate-200",
};

function makeEmptyQuestion(subjects: SubjectItem[]): AdminQuestionItem {
  const first = subjects[0];
  return {
    id: "",
    subject_id: first?.id ?? "",
    subject_code: first?.code ?? "",
    topic_id: null,
    question_text: "",
    question_image_path: null,
    difficulty: null,
    points: first?.code === "PRACTICAL" ? 0 : 5,
    status: "draft",
    review_status: "BELUM DIVERIFIKASI",
    review_note: null,
    source_file: null,
    source_number: null,
    correct_option_label: first?.code === "PRACTICAL" ? null : "A",
    explanation: null,
    updated_at: new Date().toISOString(),
    options: LABELS.map((label) => ({
      option_label: label,
      option_text: "",
      option_weight: null,
    })),
  };
}

function padOptions(options: AdminQuestionOption[]): AdminQuestionOption[] {
  const byLabel = new Map(options.map((o) => [o.option_label, o]));
  return LABELS.map((label) => ({
    id: byLabel.get(label)?.id,
    option_label: label,
    option_text: byLabel.get(label)?.option_text ?? "",
    option_weight: byLabel.get(label)?.option_weight ?? null,
  }));
}

export function AdminQuestionBank({
  initialQuestions,
  subjects: initialSubjects,
  totalCount,
  packages = [],
}: {
  initialQuestions: AdminQuestionItem[];
  subjects: SubjectItem[];
  totalCount: number;
  packages?: PackageTargetItem[];
}) {
  const router = useRouter();
  const [subjects, setSubjects] = useState<SubjectItem[]>(initialSubjects);
  const [topics, setTopics] = useState<TopicItem[]>([]);
  const [topicSubjectId, setTopicSubjectId] = useState(initialSubjects[0]?.id ?? "");
  const [topicName, setTopicName] = useState("");
  const [topicSlug, setTopicSlug] = useState("");
  const [taxonomyMessage, setTaxonomyMessage] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [subjectFilter, setSubjectFilter] = useState<string>("ALL");
  const [reviewFilter, setReviewFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");

  const [editingQ, setEditingQ] = useState<AdminQuestionItem | null>(null);
  const [isNewQuestion, setIsNewQuestion] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [drawerError, setDrawerError] = useState<string | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [csvText, setCsvText] = useState("");
  const [csvFileName, setCsvFileName] = useState("");
  const [csvMode, setCsvMode] = useState<"strict" | "partial">("strict");
  const [csvPreview, setCsvPreview] = useState<CsvImportPreviewResult | null>(null);
  const [csvLoading, setCsvLoading] = useState(false);
  const [csvProgressLabel, setCsvProgressLabel] = useState<string | null>(null);
  const [csvError, setCsvError] = useState<string | null>(null);

  const [importHistory, setImportHistory] = useState<ImportHistoryItem[]>([]);
  const [historyMigrationPending, setHistoryMigrationPending] = useState(false);
  const [selectedHistoryId, setSelectedHistoryId] = useState<string | null>(null);

  const [bootstrapping, setBootstrapping] = useState(false);

  const [selectedQuestionIds, setSelectedQuestionIds] = useState<string[]>([]);
  const [targetPackageId, setTargetPackageId] = useState<string>(packages[0]?.id ?? "");
  const [assigning, setAssigning] = useState(false);
  const [assignError, setAssignError] = useState<string | null>(null);

  const toggleSelectQuestion = (id: string) => {
    setSelectedQuestionIds((prev) =>
      prev.includes(id) ? prev.filter((qId) => qId !== id) : [...prev, id]
    );
  };

  const handleAssignToPackage = async (idsToAssign: string[]) => {
    if (!targetPackageId) {
      setAssignError("Pilih paket/versi tujuan terlebih dahulu.");
      return;
    }
    if (idsToAssign.length === 0) {
      setAssignError("Pilih minimal satu soal terlebih dahulu.");
      return;
    }
    setAssigning(true);
    setAssignError(null);
    setBannerMessage(null);
    try {
      const res = await fetch(
        `/api/admin/packages/${encodeURIComponent(targetPackageId)}/questions`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ questionIds: idsToAssign }),
        }
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error ?? "Gagal memasukkan soal ke paket.");
      }
      setSelectedQuestionIds([]);
      setBannerMessage(
        `${body.addedCount} soal ditambahkan ke "${body.packageTitle}"` +
          (body.skippedCount > 0 ? ` (${body.skippedCount} duplikat dilewati)` : "") +
          `. Total soal paket sekarang: ${body.totalQuestions}.`
      );
      router.refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal memasukkan soal ke paket.";
      setAssignError(msg);
      if (editingQ) setDrawerError(msg);
    } finally {
      setAssigning(false);
    }
  };

  const loadImportHistory = async () => {
    try {
      const res = await fetch("/api/admin/questions/import/history?page=1&pageSize=15", {
        cache: "no-store",
      });
      if (!res.ok) return;
      const body = await res.json().catch(() => ({}));
      setImportHistory(Array.isArray(body.items) ? body.items : []);
      setHistoryMigrationPending(Boolean(body.migrationPending));
    } catch {
      // Ignore background history load failures
    }
  };

  useEffect(() => {
    void loadImportHistory();
  }, []);

  useEffect(() => {
    setSubjects(initialSubjects);
    if (!topicSubjectId && initialSubjects[0]?.id) {
      setTopicSubjectId(initialSubjects[0].id);
    }
  }, [initialSubjects, topicSubjectId]);

  useEffect(() => {
    const activeSubj = editingQ?.subject_id || topicSubjectId;
    if (!activeSubj) {
      setTopics([]);
      return;
    }
    fetch(`/api/admin/topics?subjectId=${encodeURIComponent(activeSubj)}`)
      .then((r) => (r.ok ? r.json() : { topics: [] }))
      .then((body) => setTopics(body.topics ?? []))
      .catch(() => setTopics([]));
  }, [editingQ?.subject_id, topicSubjectId]);

  const counts = useMemo(() => {
    let verified = 0;
    let unverified = 0;
    let fix = 0;
    for (const q of initialQuestions) {
      if (q.review_status === "TERVERIFIKASI") verified++;
      else if (q.review_status === "PERBAIKI") fix++;
      else unverified++;
    }
    return { total: totalCount, verified, unverified, fix };
  }, [initialQuestions, totalCount]);

  const filteredQuestions = useMemo(() => {
    const qLower = search.trim().toLowerCase();
    return initialQuestions.filter((item) => {
      if (subjectFilter !== "ALL" && item.subject_code !== subjectFilter) return false;
      if (reviewFilter !== "ALL" && item.review_status !== reviewFilter) return false;
      if (statusFilter !== "ALL" && item.status !== statusFilter) return false;
      if (qLower) {
        const haystack = [
          item.question_text,
          item.source_file ?? "",
          item.source_number ?? "",
          item.id,
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(qLower)) return false;
      }
      return true;
    });
  }, [initialQuestions, search, subjectFilter, reviewFilter, statusFilter]);

  const handleBootstrapSubjects = async () => {
    const defaults = [
      { code: "GENERAL", name: "Tes Wawasan Kebangsaan (TWK)" },
      { code: "LOGIC", name: "Tes Intelegensia Umum (TIU)" },
      { code: "PRACTICAL", name: "Tes Karakteristik Pribadi (TKP)" },
    ];
    const missing = defaults.filter((d) => !subjects.some((s) => s.code === d.code));
    if (missing.length === 0) {
      setBannerMessage("Kategori TWK/TIU/TKP sudah lengkap.");
      return;
    }

    setBootstrapping(true);
    setBannerMessage(null);
    try {
      const created: SubjectItem[] = [];
      for (const s of missing) {
        const res = await fetch("/api/admin/subjects", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(s),
        });
        if (!res.ok && res.status !== 409) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error ?? "Gagal menyiapkan kategori.");
        }
        if (res.ok) {
          const body = await res.json();
          created.push(body.subject);
        }
      }
      const next = [...subjects, ...created];
      setSubjects(next);
      if (!topicSubjectId && next[0]?.id) setTopicSubjectId(next[0].id);
      setBannerMessage("Kategori TWK/TIU/TKP berhasil disiapkan.");
      router.refresh();
    } catch (err) {
      setBannerMessage(err instanceof Error ? err.message : "Gagal menyiapkan kategori.");
    } finally {
      setBootstrapping(false);
    }
  };

  const openCreateDrawer = () => {
    setDrawerError(null);
    setIsNewQuestion(true);
    setEditingQ(makeEmptyQuestion(subjects));
  };

  const openEditDrawer = (q: AdminQuestionItem) => {
    setDrawerError(null);
    setIsNewQuestion(false);
    const cloned = structuredClone(q);
    cloned.options = padOptions(cloned.options);
    setEditingQ(cloned);
  };

  const handleUploadImage = async (file: File | undefined) => {
    if (!file || !editingQ) return;
    setUploadingImage(true);
    setDrawerError(null);
    try {
      const formData = new FormData();
      formData.set("file", file);
      const res = await fetch("/api/admin/question-images", { method: "POST", body: formData });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "Gagal mengunggah gambar.");
      setEditingQ({ ...editingQ, question_image_path: body.path });
    } catch (err) {
      setDrawerError(err instanceof Error ? err.message : "Gagal mengunggah gambar.");
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSaveQuestion = async (
    nextReviewStatus?: "BELUM DIVERIFIKASI" | "PERBAIKI" | "TERVERIFIKASI",
    publishAfterVerify?: boolean
  ) => {
    if (!editingQ) return;
    setDrawerError(null);

    if (!editingQ.subject_id) {
      setDrawerError("Pilih kategori soal terlebih dahulu.");
      return;
    }
    if (editingQ.question_text.trim().length < 5) {
      setDrawerError("Teks pertanyaan minimal 5 karakter.");
      return;
    }

    const preparedOptions = editingQ.options
      .filter((o) => o.option_text.trim().length > 0)
      .map((o) => ({
        option_label: o.option_label,
        option_text: o.option_text.trim(),
        option_weight:
          editingQ.subject_code === "PRACTICAL" && o.option_weight !== null
            ? Number(o.option_weight)
            : null,
      }));

    if (preparedOptions.length < 2) {
      setDrawerError("Minimal 2 pilihan jawaban wajib diisi.");
      return;
    }

    const targetReview = nextReviewStatus ?? editingQ.review_status;
    const targetStatus = publishAfterVerify ? "published" : editingQ.status;

    if (targetStatus === "published" && targetReview !== "TERVERIFIKASI") {
      setDrawerError("Hanya soal berstatus TERVERIFIKASI yang boleh dipublikasikan.");
      return;
    }

    if (editingQ.subject_code === "PRACTICAL") {
      if (
        targetStatus === "published" &&
        (preparedOptions.length !== 5 ||
          preparedOptions.some(
            (o) => o.option_weight === null || o.option_weight < 1 || o.option_weight > 5
          ))
      ) {
        setDrawerError(
          "Soal TKP wajib memiliki bobot 1 s.d. 5 di kelima opsi (A–E) sebelum publish."
        );
        return;
      }
    } else if (targetStatus === "published" && !editingQ.correct_option_label) {
      setDrawerError("Soal TWK/TIU wajib memiliki Kunci Jawaban (A–E) sebelum publish.");
      return;
    }

    setIsSaving(true);
    try {
      const url = isNewQuestion
        ? "/api/admin/questions"
        : `/api/admin/questions/${encodeURIComponent(editingQ.id)}`;
      const method = isNewQuestion ? "POST" : "PUT";

      const payload = {
        subject_id: editingQ.subject_id,
        topic_id: editingQ.topic_id || null,
        question_text: editingQ.question_text.trim(),
        question_image_path: editingQ.question_image_path || null,
        difficulty: editingQ.difficulty,
        points: Number.isFinite(editingQ.points) ? editingQ.points : 5,
        status: targetStatus,
        review_status: targetReview,
        review_note: editingQ.review_note?.trim() || null,
        correct_option_label:
          editingQ.subject_code === "PRACTICAL" ? null : editingQ.correct_option_label,
        explanation: editingQ.explanation?.trim() || null,
        options: preparedOptions,
      };

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || "Gagal menyimpan perubahan soal.");
      }

      setEditingQ(null);
      setBannerMessage(isNewQuestion ? "Soal baru berhasil dibuat." : "Perubahan soal tersimpan.");
      router.refresh();
    } catch (err) {
      setDrawerError(err instanceof Error ? err.message : "Terjadi kesalahan server.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleCsvFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvFileName(file.name);
    setCsvPreview(null);
    setCsvError(null);
    const text = await file.text();
    setCsvText(text);
  };

  const handleRunCsvImport = async (dryRun: boolean) => {
    if (!csvText.trim()) {
      setCsvError("Pilih atau tempel isi file CSV terlebih dahulu.");
      return;
    }
    setCsvLoading(true);
    setCsvError(null);
    setCsvProgressLabel(
      dryRun ? "Memvalidasi struktur dan isi CSV di server..." : "Menyimpan soal ke PostgreSQL..."
    );

    try {
      const res = await fetch("/api/admin/questions/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          csv: csvText,
          dryRun,
          mode: csvMode,
          filename: csvFileName || "upload.csv",
        }),
      });
      const data = (await res.json().catch(() => ({}))) as CsvImportPreviewResult & {
        error?: string;
      };
      if (!res.ok && res.status !== 422) {
        throw new Error(data.error || "Gagal memproses CSV.");
      }

      if (dryRun) {
        setCsvPreview(data);
      } else if (data.status === "rejected") {
        setCsvPreview(data);
        setCsvError(
          `Strict Mode: impor ditolak karena ditemukan ${data.rejectedCount} baris error. Perbaiki CSV atau pilih Partial Mode.`
        );
        void loadImportHistory();
      } else {
        const importedCount = data.importedCount ?? (Array.isArray(data.importedIds) ? data.importedIds.length : 0);
        setCsvModalOpen(false);
        setCsvText("");
        setCsvFileName("");
        setCsvPreview(null);
        setBannerMessage(
          `Impor CSV selesai (${csvMode.toUpperCase()}): ${importedCount} soal disimpan sebagai draft, ${data.duplicateCount ?? 0} duplikat dilewati, ${data.rejectedCount ?? 0} gagal.`
        );
        void loadImportHistory();
        router.refresh();
      }
    } catch (err) {
      setCsvError(err instanceof Error ? err.message : "Gagal mengimpor CSV.");
    } finally {
      setCsvLoading(false);
      setCsvProgressLabel(null);
    }
  };

  const handleCreateSubject = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    setTaxonomyMessage(null);
    try {
      const res = await fetch("/api/admin/subjects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: form.get("code"), name: form.get("name") }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "Gagal membuat kategori.");
      setSubjects((prev) => [...prev, body.subject]);
      formEl.reset();
      setTaxonomyMessage("Kategori dibuat.");
      router.refresh();
    } catch (err) {
      setTaxonomyMessage(err instanceof Error ? err.message : "Gagal membuat kategori.");
    }
  };

  const handleCreateTopic = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setTaxonomyMessage(null);
    try {
      const res = await fetch("/api/admin/topics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject_id: topicSubjectId, name: topicName, slug: topicSlug }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "Gagal membuat topik.");
      setTopics((prev) => [...prev, body.topic]);
      setTopicName("");
      setTopicSlug("");
      setTaxonomyMessage("Topik dibuat.");
    } catch (err) {
      setTaxonomyMessage(err instanceof Error ? err.message : "Gagal membuat topik.");
    }
  };

  const hasAllCoreSubjects =
    subjects.some((s) => s.code === "GENERAL") &&
    subjects.some((s) => s.code === "LOGIC") &&
    subjects.some((s) => s.code === "PRACTICAL");

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 p-6 lg:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Top Nav Breadcrumb */}
        <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-indigo-600">
          <Link href="/dashboard" className="hover:underline">
            ← Dashboard
          </Link>
          <Link href="/admin/packages" className="hover:underline">
            Paket Ujian
          </Link>
          <Link href="/admin/users" className="hover:underline">
            Pengguna Internal
          </Link>
        </div>

        {/* Header & Counter */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">Admin / Bank Soal & Verifikasi</p>
            <h1 className="text-2xl font-bold text-slate-900 mt-1">Bank Soal & Verifikasi</h1>
            <div className="mt-2 inline-flex flex-wrap items-center gap-2 px-3 py-1 rounded-full bg-white border border-slate-200 text-xs text-slate-600">
              <span>
                Total: <strong className="text-slate-900">{counts.total} soal</strong>
              </span>
              <span>•</span>
              <span>
                Terverifikasi: <strong className="text-emerald-700">{counts.verified}</strong>
              </span>
              <span>•</span>
              <span>
                Belum Diverifikasi: <strong className="text-slate-700">{counts.unverified}</strong>
              </span>
              <span>•</span>
              <span>
                Perlu Perbaikan: <strong className="text-amber-700">{counts.fix}</strong>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!hasAllCoreSubjects && (
              <button
                type="button"
                onClick={() => void handleBootstrapSubjects()}
                disabled={bootstrapping}
                className="px-4 py-2 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-sm font-semibold hover:bg-amber-100 transition disabled:opacity-50"
              >
                {bootstrapping ? "Menyiapkan..." : "⚡ Siapkan TWK/TIU/TKP"}
              </button>
            )}

            <button
              type="button"
              onClick={() => setCsvModalOpen(true)}
              className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-800 text-sm font-semibold hover:bg-slate-100 transition shadow-2xs"
            >
              ⤓ Impor CSV
            </button>

            <button
              type="button"
              onClick={openCreateDrawer}
              disabled={subjects.length === 0}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition disabled:opacity-50"
            >
              + Tambah Soal
            </button>
          </div>
        </div>

        {bannerMessage && (
          <div
            role="status"
            className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800"
          >
            {bannerMessage}
          </div>
        )}

        {/* Filter & Search Bar */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari teks soal, sumber_file, nomor, atau ID..."
              className="w-full md:w-96 px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-white"
            >
              <option value="ALL">Semua Status Publish</option>
              <option value="draft">Draft</option>
              <option value="published">Published</option>
              <option value="archived">Archived</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {[
              { id: "ALL", label: "Semua Kategori" },
              { id: "GENERAL", label: "TWK (Wawasan Kebangsaan)" },
              { id: "LOGIC", label: "TIU (Intelegensia Umum)" },
              { id: "PRACTICAL", label: "TKP (Karakteristik Pribadi)" },
            ].map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSubjectFilter(cat.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                  subjectFilter === cat.id
                    ? "bg-indigo-600 border-indigo-600 text-white"
                    : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: "ALL", label: "Semua Status Review" },
              { id: "TERVERIFIKASI", label: "● TERVERIFIKASI" },
              { id: "BELUM DIVERIFIKASI", label: "BELUM DIVERIFIKASI" },
              { id: "PERBAIKI", label: "PERBAIKI" },
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setReviewFilter(st.id)}
                className={`px-3 py-1 rounded-full text-xs font-semibold border transition ${
                  reviewFilter === st.id
                    ? "bg-slate-900 border-slate-900 text-white"
                    : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>

        {/* Bulk Assign Questions to Target Package/Version */}
        {packages.length > 0 && (
          <div className="bg-white border border-indigo-200 rounded-2xl p-4 shadow-2xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-bold text-slate-700">
                Masukkan ke Paket / Versi Tujuan:
              </span>
              <select
                value={targetPackageId}
                onChange={(e) => {
                  setTargetPackageId(e.target.value);
                  setAssignError(null);
                }}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 max-w-xs"
              >
                {packages.map((pkg) => (
                  <option key={pkg.id} value={pkg.id}>
                    {pkg.title} ({pkg.questionCount} soal · {pkg.status})
                  </option>
                ))}
              </select>
              <span className="text-xs text-slate-500">
                {selectedQuestionIds.length} soal dipilih
              </span>
            </div>

            <div className="flex items-center gap-2">
              {selectedQuestionIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedQuestionIds([])}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Batal Pilih
                </button>
              )}
              <button
                type="button"
                disabled={assigning || selectedQuestionIds.length === 0 || !targetPackageId}
                onClick={() => void handleAssignToPackage(selectedQuestionIds)}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition disabled:opacity-50"
              >
                {assigning
                  ? "Menambahkan..."
                  : `+ Masukkan ke Paket (${selectedQuestionIds.length})`}
              </button>
            </div>
            {assignError && (
              <p className="w-full text-xs font-medium text-rose-700">{assignError}</p>
            )}
          </div>
        )}

        {/* Data Table */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-3 w-10">
                    <input
                      type="checkbox"
                      aria-label="Pilih semua soal hasil filter"
                      checked={
                        filteredQuestions.length > 0 &&
                        filteredQuestions.every((fq) => selectedQuestionIds.includes(fq.id))
                      }
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedQuestionIds(
                            Array.from(
                              new Set([
                                ...selectedQuestionIds,
                                ...filteredQuestions.map((fq) => fq.id),
                              ])
                            )
                          );
                        } else {
                          const filteredSet = new Set(filteredQuestions.map((fq) => fq.id));
                          setSelectedQuestionIds(
                            selectedQuestionIds.filter((id) => !filteredSet.has(id))
                          );
                        }
                      }}
                      className="w-4 h-4 rounded border-slate-300 text-indigo-600"
                    />
                  </th>
                  <th className="py-3 px-4">Sumber / No</th>
                  <th className="py-3 px-4">Kategori</th>
                  <th className="py-3 px-4">Cuplikan Pertanyaan</th>
                  <th className="py-3 px-4">Kunci / Bobot</th>
                  <th className="py-3 px-4">Publish</th>
                  <th className="py-3 px-4">Status Review</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredQuestions.map((q) => {
                  const cat = CATEGORY_BADGE[q.subject_code] ?? {
                    short: q.subject_code,
                    full: q.subject_code,
                    color: "bg-slate-100 text-slate-700 border-slate-200",
                  };
                  const isSelectedRow = editingQ?.id === q.id;
                  const hasAllTkpWeights =
                    q.subject_code === "PRACTICAL" &&
                    q.options.length === 5 &&
                    q.options.every((o) => o.option_weight !== null);

                  return (
                    <tr
                      key={q.id}
                      onClick={() => openEditDrawer(q)}
                      className={`cursor-pointer transition ${
                        isSelectedRow ? "bg-indigo-50/80" : "hover:bg-slate-50"
                      }`}
                    >
                      <td
                        className="py-3.5 px-3"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          aria-label={`Pilih soal ${q.source_number ?? q.id}`}
                          checked={selectedQuestionIds.includes(q.id)}
                          onChange={() => toggleSelectQuestion(q.id)}
                          className="w-4 h-4 rounded border-slate-300 text-indigo-600"
                        />
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {q.source_file ? `${q.source_file} #${q.source_number ?? "-"}` : q.id.slice(0, 8)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`px-2.5 py-0.5 rounded-md text-xs font-bold border ${cat.color}`}
                        >
                          {cat.short}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 max-w-md">
  {q.question_image_url ? (
    <div className="space-y-1.5">
      <img
        src={q.question_image_url}
        alt={`Ilustrasi ${q.source_number ?? "soal"}`}
        className="max-h-24 max-w-48 rounded-lg border border-slate-200 bg-white object-contain"
      />
      <span className="text-[11px] text-indigo-600 font-medium">
        Soal berbasis gambar
      </span>
    </div>
  ) : (
    <p className="text-slate-800 line-clamp-2 text-xs lg:text-sm">
      {q.question_text || "Belum ada teks pertanyaan"}
    </p>
  )}
</td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-xs font-medium text-slate-700">
                        {q.subject_code === "PRACTICAL" ? (
                          hasAllTkpWeights ? (
                            <span className="text-emerald-700 font-semibold">Bobot A–E (1–5)</span>
                          ) : (
                            <span className="text-rose-600">Bobot belum lengkap</span>
                          )
                        ) : q.correct_option_label ? (
                          <span>Kunci: {q.correct_option_label}</span>
                        ) : (
                          <span className="text-slate-400">Belum diisi</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold uppercase ${
                            q.status === "published"
                              ? "bg-indigo-50 text-indigo-700"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {q.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                            REVIEW_BADGE[q.review_status] ?? REVIEW_BADGE["BELUM DIVERIFIKASI"]
                          }`}
                        >
                          {q.review_status}
                        </span>
                      </td>
                    </tr>
                  );
                })}

                {filteredQuestions.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                      Tidak ada soal yang cocok dengan filter saat ini.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Collapsible Import History */}
        <details className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs">
          <summary className="cursor-pointer text-sm font-bold text-slate-800">
            Riwayat Impor CSV ({importHistory.length})
          </summary>
          {historyMigrationPending ? (
            <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              Tabel <code>public.question_import_history</code> belum dimigrasi di Supabase.
              Jalankan file migrasi{" "}
              <code>supabase/migrations/20261231002500_question_import_history.sql</code> untuk
              mengaktifkan riwayat impor permanen.
            </p>
          ) : importHistory.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">
              Belum ada riwayat impor CSV yang tercatat.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-3 py-2.5">File / Waktu</th>
                    <th className="px-3 py-2.5">Mode</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5">Total</th>
                    <th className="px-3 py-2.5">Impor</th>
                    <th className="px-3 py-2.5">Duplikat</th>
                    <th className="px-3 py-2.5">Gagal</th>
                    <th className="px-3 py-2.5 text-right">Laporan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {importHistory.map((item) => {
                    const isExpanded = selectedHistoryId === item.id;
                    const hasReport =
                      (item.error_report?.length ?? 0) > 0 ||
                      (item.duplicate_report?.length ?? 0) > 0;
                    const statusBadge =
                      item.status === "completed"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : item.status === "partial"
                        ? "border-amber-200 bg-amber-50 text-amber-800"
                        : "border-rose-200 bg-rose-50 text-rose-700";

                    return (
                      <React.Fragment key={item.id}>
                        <tr className="hover:bg-slate-50">
                          <td className="px-3 py-2.5">
                            <p className="font-semibold text-slate-800">{item.filename}</p>
                            <p className="text-[11px] text-slate-500">
                              {new Date(item.created_at).toLocaleString("id-ID")}
                            </p>
                          </td>
                          <td className="px-3 py-2.5 uppercase font-semibold text-slate-600">
                            {item.import_mode}
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${statusBadge}`}
                            >
                              {item.status}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 font-mono">{item.total_rows}</td>
                          <td className="px-3 py-2.5 font-mono text-emerald-700 font-bold">
                            {item.imported_rows}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-amber-700">
                            {item.duplicate_rows}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-rose-700">
                            {item.invalid_rows}
                          </td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-2">
                            {hasReport && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSelectedHistoryId(isExpanded ? null : item.id)
                                  }
                                  className="text-indigo-600 font-semibold hover:underline"
                                >
                                  {isExpanded ? "Tutup" : "Detail"}
                                </button>
                                <a
                                  href={`/api/admin/questions/import/history/${encodeURIComponent(item.id)}/errors`}
                                  className="text-slate-700 font-semibold hover:underline"
                                >
                                  Unduh CSV
                                </a>
                              </>
                            )}
                          </td>
                        </tr>
                        {isExpanded && hasReport && (
                          <tr className="bg-slate-50/70">
                            <td colSpan={8} className="px-4 py-3 space-y-1">
                              {(item.error_report ?? []).map((e, idx) => (
                                <p key={`e-${idx}`} className="text-rose-700">
                                  {e.rowNumber ? `Baris ${e.rowNumber}: ` : ""}
                                  {e.message}
                                </p>
                              ))}
                              {(item.duplicate_report ?? []).map((d, idx) => (
                                <p key={`d-${idx}`} className="text-amber-800">
                                  {d.rowNumber ? `Baris ${d.rowNumber}: ` : ""}
                                  duplikat — {d.reason}
                                </p>
                              ))}
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </details>

        {/* Collapsible Taxonomy Management (Subjects & Topics) */}
        <details className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs">
          <summary className="cursor-pointer text-sm font-bold text-slate-800">
            Kelola Kategori & Topik ({subjects.length} kategori)
          </summary>
          {taxonomyMessage && (
            <p className="mt-3 text-xs font-medium text-indigo-700">{taxonomyMessage}</p>
          )}
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-6">
            <form onSubmit={(e) => void handleCreateSubject(e)} className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Tambah Kategori
              </h3>
              <div className="grid grid-cols-2 gap-2">
                <input
                  name="code"
                  required
                  minLength={2}
                  maxLength={32}
                  placeholder="Kode (cth: GENERAL)"
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
                <input
                  name="name"
                  required
                  minLength={2}
                  maxLength={120}
                  placeholder="Nama kategori"
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <button
                type="submit"
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
              >
                Tambah Kategori
              </button>
            </form>

            <form onSubmit={(e) => void handleCreateTopic(e)} className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Tambah Topik
              </h3>
              <div className="grid grid-cols-3 gap-2">
                <select
                  required
                  value={topicSubjectId}
                  onChange={(e) => setTopicSubjectId(e.target.value)}
                  className="rounded-xl border border-slate-200 px-2 py-2 text-xs bg-white"
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code}
                    </option>
                  ))}
                </select>
                <input
                  required
                  value={topicName}
                  onChange={(e) => setTopicName(e.target.value)}
                  placeholder="Nama topik"
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
                <input
                  required
                  value={topicSlug}
                  onChange={(e) => setTopicSlug(e.target.value)}
                  placeholder="slug-topik"
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={subjects.length === 0}
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                Tambah Topik
              </button>
            </form>
          </div>
        </details>
      </div>

      {/* Slide-Over Drawer */}
      {editingQ && (
        <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/30 backdrop-blur-[1px]">
          <div className="relative w-full max-w-2xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  {isNewQuestion ? "Soal Baru" : "Edit Soal"} •{" "}
                  {CATEGORY_BADGE[editingQ.subject_code]?.full ?? editingQ.subject_code}
                </p>
                <h2 className="text-lg font-bold text-slate-900">Detail & Verifikasi Soal</h2>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-bold border ${
                    REVIEW_BADGE[editingQ.review_status]
                  }`}
                >
                  {editingQ.review_status}
                </span>
                <button
                  type="button"
                  onClick={() => setEditingQ(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {drawerError && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
                  {drawerError}
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Kategori</label>
                  <select
                    value={editingQ.subject_id}
                    onChange={(e) => {
                      const nextSubj = subjects.find((s) => s.id === e.target.value);
                      setEditingQ({
                        ...editingQ,
                        subject_id: e.target.value,
                        subject_code: nextSubj?.code ?? "",
                        topic_id: null,
                        correct_option_label:
                          nextSubj?.code === "PRACTICAL" ? null : editingQ.correct_option_label ?? "A",
                      });
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} — {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Topik</label>
                  <select
                    value={editingQ.topic_id ?? ""}
                    onChange={(e) =>
                      setEditingQ({ ...editingQ, topic_id: e.target.value || null })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    <option value="">Tanpa topik</option>
                    {topics.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Poin Soal</label>
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    step="0.5"
                    value={editingQ.points}
                    onChange={(e) =>
                      setEditingQ({ ...editingQ, points: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Status Review
                  </label>
                  <select
                    value={editingQ.review_status}
                    onChange={(e) =>
                      setEditingQ({
                        ...editingQ,
                        review_status: e.target.value as AdminQuestionItem["review_status"],
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="BELUM DIVERIFIKASI">BELUM DIVERIFIKASI</option>
                    <option value="PERBAIKI">PERBAIKI</option>
                    <option value="TERVERIFIKASI">TERVERIFIKASI</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Status Publikasi
                  </label>
                  <select
                    value={editingQ.status}
                    onChange={(e) =>
                      setEditingQ({
                        ...editingQ,
                        status: e.target.value as AdminQuestionItem["status"],
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="draft">Draft</option>
                    <option value="published">Published</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Teks Pertanyaan
                </label>
                <textarea
                  rows={4}
                  value={editingQ.question_text}
                  onChange={(e) => setEditingQ({ ...editingQ, question_text: e.target.value })}
                  className="w-full p-3 rounded-xl border border-slate-200 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Gambar Ilustrasi (opsional; JPG/PNG/WebP maks. 5MB)
                </label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={uploadingImage}
                  onChange={(e) => void handleUploadImage(e.target.files?.[0])}
                  className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold"
                />
                {editingQ.question_image_path && (
  <div className="mt-3 space-y-2">
    {editingQ.question_image_url && (
      <img
        src={editingQ.question_image_url}
        alt="Preview gambar pertanyaan"
        className="max-h-72 w-full rounded-xl border border-slate-200 bg-slate-50 object-contain p-2"
      />
    )}
    <p className="text-[11px] font-mono text-slate-500 break-all">
      Terpasang: {editingQ.question_image_path}
    </p>
  </div>
)}
              </div>

              <div className="space-y-2.5">
                <label className="block text-xs font-bold text-slate-700">
                  {editingQ.subject_code === "PRACTICAL"
                    ? "Pilihan Jawaban & Bobot Poin TKP (1 s.d. 5)"
                    : "Pilihan Jawaban & Kunci Benar"}
                </label>

                {editingQ.options.map((opt, idx) => (
                  <div key={opt.option_label} className="flex items-start gap-2.5">
                    <span className="mt-2 w-7 h-7 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center shrink-0">
                      {opt.option_label}
                    </span>

                    <textarea
                      rows={2}
                      value={opt.option_text}
                      onChange={(e) => {
                        const nextOpts = [...editingQ.options];
                        nextOpts[idx] = { ...opt, option_text: e.target.value };
                        setEditingQ({ ...editingQ, options: nextOpts });
                      }}
                      className="flex-1 p-2.5 rounded-xl border border-slate-200 text-xs lg:text-sm"
                    />

                    {editingQ.subject_code === "PRACTICAL" ? (
                      <div className="w-24 shrink-0">
                        <input
                          type="number"
                          min={1}
                          max={5}
                          placeholder="Bobot"
                          value={opt.option_weight ?? ""}
                          onChange={(e) => {
                            const val = e.target.value === "" ? null : Number(e.target.value);
                            const nextOpts = [...editingQ.options];
                            nextOpts[idx] = { ...opt, option_weight: val };
                            setEditingQ({ ...editingQ, options: nextOpts });
                          }}
                          className="w-full px-2.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-center"
                        />
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          setEditingQ({ ...editingQ, correct_option_label: opt.option_label })
                        }
                        className={`mt-1 px-3 py-1.5 rounded-xl text-xs font-bold border shrink-0 transition ${
                          editingQ.correct_option_label === opt.option_label
                            ? "bg-emerald-600 border-emerald-600 text-white"
                            : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        {editingQ.correct_option_label === opt.option_label ? "✓ Kunci" : "Set Kunci"}
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Pembahasan & Analisis
                </label>
                <textarea
                  rows={3}
                  value={editingQ.explanation ?? ""}
                  onChange={(e) => setEditingQ({ ...editingQ, explanation: e.target.value })}
                  placeholder="Tuliskan penjelasan kunci jawaban atau distribusi skor TKP..."
                  className="w-full p-3 rounded-xl border border-slate-200 text-sm leading-relaxed"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Catatan Review Internal (Opsional)
                </label>
                <input
                  type="text"
                  value={editingQ.review_note ?? ""}
                  onChange={(e) => setEditingQ({ ...editingQ, review_note: e.target.value })}
                  placeholder="Misal: Cek kembali redaksi opsi D..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              {!isNewQuestion && packages.length > 0 && (
                <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-4 space-y-2">
                  <label className="block text-xs font-bold text-indigo-800">
                    Masukkan Soal Ini ke Paket / Versi Tujuan
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <select
                      value={targetPackageId}
                      onChange={(e) => setTargetPackageId(e.target.value)}
                      className="flex-1 min-w-48 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold"
                    >
                      {packages.map((pkg) => (
                        <option key={pkg.id} value={pkg.id}>
                          {pkg.title} ({pkg.questionCount} soal · {pkg.status})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={assigning || !targetPackageId}
                      onClick={() => void handleAssignToPackage([editingQ.id])}
                      className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
                    >
                      {assigning ? "Menambahkan..." : "+ Masukkan ke Paket"}
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setEditingQ(null)}
                disabled={isSaving}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Batal
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleSaveQuestion()}
                  disabled={isSaving || uploadingImage}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
                >
                  Simpan
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveQuestion("TERVERIFIKASI", true)}
                  disabled={isSaving || uploadingImage}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition disabled:opacity-50"
                >
                  {isSaving ? "Menyimpan..." : "✓ Set Terverifikasi & Publish"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CSV Import Modal */}
      {csvModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">Impor Bank Soal dari CSV</h3>
              <button
                type="button"
                onClick={() => setCsvModalOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                ✕
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs text-slate-600 leading-relaxed">
                Mendukung template standar (<code>question_code, category, subcategory, ...</code>)
                maupun format lama (<code>sumber_file, nomor, kategori, ...</code>). Semua soal
                masuk sebagai <strong>Draft</strong>.
              </p>
              <a
                href="/api/admin/questions/import/template"
                className="shrink-0 rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
              >
                ⤓ Unduh Template CSV
              </a>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block text-xs font-bold text-slate-700">
                Mode Impor
                <select
                  value={csvMode}
                  onChange={(e) => setCsvMode(e.target.value as "strict" | "partial")}
                  className="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold"
                >
                  <option value="strict">Strict Mode (default — tolak jika ada error)</option>
                  <option value="partial">Partial Mode (impor valid, laporkan error)</option>
                </select>
              </label>

              <div className="text-xs text-slate-500 flex items-end pb-2">
                Batas ukuran: maks. 5 MB · Format: <code>.csv</code> UTF-8
              </div>
            </div>

            <div className="border-2 border-dashed border-slate-200 rounded-xl p-5 text-center bg-slate-50">
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => void handleCsvFileChange(e)}
                className="block w-full text-xs text-slate-600 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-indigo-600 file:text-white hover:file:bg-indigo-700"
              />
              {csvFileName && (
                <p className="text-xs font-medium text-slate-700 mt-2">
                  File terpilih: <strong>{csvFileName}</strong>
                </p>
              )}
            </div>

            {csvProgressLabel && (
              <div className="flex items-center gap-2 rounded-xl border border-indigo-100 bg-indigo-50 px-3 py-2 text-xs font-medium text-indigo-700">
                <span className="h-2 w-2 rounded-full bg-indigo-600 animate-ping" />
                <span>{csvProgressLabel}</span>
              </div>
            )}

            {csvError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                {csvError}
              </div>
            )}

            {csvPreview && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-[11px] font-bold text-slate-600 uppercase">
                      Total Rows
                    </span>
                    <p className="text-2xl font-extrabold text-slate-900 mt-0.5">
                      {csvPreview.totalRows ??
                        csvPreview.validCount +
                          csvPreview.duplicateCount +
                          csvPreview.rejectedCount}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                    <span className="text-[11px] font-bold text-emerald-700 uppercase">
                      Valid
                    </span>
                    <p className="text-2xl font-extrabold text-emerald-800 mt-0.5">
                      {csvPreview.validCount}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                    <span className="text-[11px] font-bold text-amber-700 uppercase">
                      Duplikat
                    </span>
                    <p className="text-2xl font-extrabold text-amber-800 mt-0.5">
                      {csvPreview.duplicateCount}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
                    <span className="text-[11px] font-bold text-rose-700 uppercase">
                      Invalid
                    </span>
                    <p className="text-2xl font-extrabold text-rose-800 mt-0.5">
                      {csvPreview.rejectedCount}
                    </p>
                  </div>
                </div>

                {csvPreview.errors && csvPreview.errors.length > 0 && (
                  <div className="max-h-32 overflow-y-auto p-3 rounded-xl bg-rose-50/40 border border-rose-200 text-xs text-rose-700 space-y-1">
                    {csvPreview.errors.slice(0, 15).map((e, idx) => (
                      <p key={idx}>
                        {e.rowNumber ? `Baris ${e.rowNumber}: ` : ""}
                        {e.message}
                      </p>
                    ))}
                  </div>
                )}

                {csvPreview.duplicates && csvPreview.duplicates.length > 0 && (
                  <div className="max-h-28 overflow-y-auto p-3 rounded-xl bg-amber-50/60 border border-amber-200 text-xs text-amber-800 space-y-1">
                    {csvPreview.duplicates.slice(0, 15).map((d, idx) => (
                      <p key={idx}>
                        Baris {d.rowNumber}: duplikat — {d.reason}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              {csvPreview &&
                csvMode === "strict" &&
                csvPreview.rejectedCount > 0 && (
                  <span className="mr-auto text-[11px] font-medium text-rose-700">
                    Strict Mode aktif: perbaiki error atau beralih ke Partial Mode.
                  </span>
                )}
              <button
                type="button"
                onClick={() => void handleRunCsvImport(true)}
                disabled={csvLoading || !csvText}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
              >
                {csvLoading ? "Memeriksa..." : "1. Cek Preview Validasi"}
              </button>

              {csvPreview && csvPreview.validCount > 0 && (
                <button
                  type="button"
                  onClick={() => void handleRunCsvImport(false)}
                  disabled={
                    csvLoading ||
                    (csvMode === "strict" && csvPreview.rejectedCount > 0)
                  }
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold disabled:opacity-50"
                >
                  {csvLoading
                    ? "Mengimpor..."
                    : `2. Konfirmasi Impor (${csvPreview.validCount} Soal)`}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminQuestionBank;
