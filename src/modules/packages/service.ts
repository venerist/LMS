import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { ApiError } from "@/lib/errors/api-error";
import { logAdminAction } from "@/lib/security/audit";
import type { CreatePackageInput, UpdatePackageInput } from "./schemas";

/**
 * Lists published packages visible to an authenticated learner.
 * Uses the user-scoped Supabase client so RLS applies automatically.
 */
export async function listPublishedPackagesForUser(
  supabase: SupabaseClient
) {
  const { data: packages, error } = await supabase
    .from("exam_packages")
    .select(
      "id, title, description, duration_seconds, show_explanation_after_submit, published_at"
    )
    .eq("status", "published")
    .order("published_at", { ascending: false });

  if (error) throw new ApiError("Failed to load exam packages", 500, "DB_ERROR");

  return packages ?? [];
}

export async function listAdminPackages(params: { page?: number; pageSize?: number } = {}) {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 20));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const admin = createAdminClient();
  const { data, error, count } = await admin
    .from("exam_packages")
    .select(
      "id, title, description, duration_seconds, status, scoring_profile_id, current_version_id, show_explanation_after_submit, published_at, created_at",
      { count: "exact" }
    )
    .order("created_at", { ascending: false })
    .range(from, to);

  if (error) throw new ApiError("Failed to load packages", 500, "DB_ERROR");
  return { items: data ?? [], page, pageSize, total: count ?? 0 };
}

export async function listAdminPackagesDetailed(params: { page?: number; pageSize?: number } = {}) {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 50));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const admin = createAdminClient();
  const { data: packages, error, count } = await admin
    .from("exam_packages")
    .select(
      "id, title, description, duration_seconds, status, current_version_id, show_explanation_after_submit, created_at",
      { count: "exact" }
    )
    .order("created_at", { ascending: false })
    .range(from, to);

  if (error) throw new ApiError("Failed to load packages", 500, "DB_ERROR");
  const rows = packages ?? [];
  const packageIds = rows.map((p) => p.id);
  const versionIds = rows.map((p) => p.current_version_id).filter((id): id is string => Boolean(id));

  const questionsByPkg = new Map<string, string[]>();
  const versionNumberById = new Map<string, number>();

  if (packageIds.length > 0) {
    const [{ data: pqRows, error: pqErr }, versionRes] = await Promise.all([
      admin
        .from("exam_package_questions")
        .select("package_id, question_id, position")
        .in("package_id", packageIds)
        .order("position", { ascending: true }),
      versionIds.length > 0
        ? admin.from("exam_package_versions").select("id, version_number").in("id", versionIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (pqErr || versionRes.error) {
      throw new ApiError("Failed to load package composition", 500, "DB_ERROR");
    }

    for (const row of pqRows ?? []) {
      const list = questionsByPkg.get(row.package_id) ?? [];
      list.push(row.question_id);
      questionsByPkg.set(row.package_id, list);
    }
    for (const v of versionRes.data ?? []) {
      versionNumberById.set(v.id, v.version_number);
    }
  }

  const items = rows.map((pkg) => ({
    id: pkg.id,
    title: pkg.title,
    description: pkg.description,
    duration_seconds: pkg.duration_seconds,
    status: pkg.status as "draft" | "published" | "archived",
    show_explanation_after_submit: Boolean(pkg.show_explanation_after_submit),
    question_ids: questionsByPkg.get(pkg.id) ?? [],
    version_number: pkg.current_version_id ? (versionNumberById.get(pkg.current_version_id) ?? null) : null,
  }));

  return { items, page, pageSize, total: count ?? 0 };
}

export async function getAdminPackage(packageId: string) {
  const admin = createAdminClient();
  const { data: pkg, error } = await admin
    .from("exam_packages")
    .select("id, title, description, duration_seconds, status, show_explanation_after_submit")
    .eq("id", packageId)
    .maybeSingle();
  if (error) throw new ApiError("Failed to load package", 500, "DB_ERROR");
  if (!pkg) throw new ApiError("Package not found", 404, "NOT_FOUND");
  const { data: questions, error: questionsError } = await admin
    .from("exam_package_questions")
    .select("question_id, position")
    .eq("package_id", packageId)
    .order("position");
  if (questionsError) throw new ApiError("Failed to load package questions", 500, "DB_ERROR");
  return { ...pkg, questions: questions ?? [] };
}

async function assertAllQuestionsPublished(questionIds: string[]) {
  if (questionIds.length === 0) return;
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("questions")
    .select("id, status")
    .in("id", questionIds);

  if (error) throw new ApiError("Failed to verify questions", 500, "DB_ERROR");
  if ((data ?? []).length !== questionIds.length) {
    throw new ApiError("One or more questions do not exist", 400, "INVALID_QUESTION");
  }
  const unpublished = (data ?? []).filter((q) => q.status !== "published");
  if (unpublished.length > 0) {
    throw new ApiError(
      "Published package can only contain published questions",
      400,
      "UNPUBLISHED_QUESTION"
    );
  }
}

async function createPackageVersionSnapshot(
  packageId: string,
  durationSeconds: number,
  showExplanation: boolean,
  scoringProfileId: string | null,
  questions: Array<{ question_id: string; position: number }>
) {
  const admin = createAdminClient();

  const { data: latest } = await admin
    .from("exam_package_versions")
    .select("version_number")
    .eq("package_id", packageId)
    .order("version_number", { ascending: false })
    .limit(1)
    .maybeSingle();

  const nextVersion = (latest?.version_number ?? 0) + 1;
  const sortedSnapshot = [...questions].sort((a, b) => a.position - b.position);

  const { data: version, error } = await admin
    .from("exam_package_versions")
    .insert({
      package_id: packageId,
      version_number: nextVersion,
      scoring_profile_id: scoringProfileId,
      duration_seconds: durationSeconds,
      show_explanation_after_submit: showExplanation,
      question_snapshot: sortedSnapshot,
    })
    .select("id, version_number")
    .single();

  if (error || !version) {
    throw new ApiError("Failed to create package version snapshot", 500, "DB_ERROR");
  }

  return version;
}

async function getBaselineScoringProfileId() {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("scoring_profiles")
    .select("id")
    .eq("name", "Blueprint baseline")
    .eq("version", 1)
    .maybeSingle();
  if (error) throw new ApiError("Failed to load baseline scoring profile", 500, "DB_ERROR");
  return data?.id ?? null;
}

export async function createPackage(actorUserId: string, input: CreatePackageInput) {
  const admin = createAdminClient();
  const questions = input.questions ?? [];
  const scoringProfileId = input.scoring_profile_id ?? await getBaselineScoringProfileId();

  if (input.status === "published") {
    await assertAllQuestionsPublished(questions.map((q) => q.question_id));
  }

  const { data: pkg, error: pkgErr } = await admin
    .from("exam_packages")
    .insert({
      title: input.title,
      description: input.description ?? null,
      duration_seconds: input.duration_seconds,
      show_explanation_after_submit: input.show_explanation_after_submit,
      scoring_profile_id: scoringProfileId,
      status: input.status,
      published_at: input.status === "published" ? new Date().toISOString() : null,
    })
    .select("id, title, status, duration_seconds, published_at")
    .single();

  if (pkgErr || !pkg) {
    throw new ApiError("Failed to create exam package", 500, "DB_ERROR");
  }

  if (questions.length > 0) {
    const { error: qErr } = await admin.from("exam_package_questions").insert(
      questions.map((q) => ({
        package_id: pkg.id,
        question_id: q.question_id,
        position: q.position,
      }))
    );
    if (qErr) {
      await admin.from("exam_packages").delete().eq("id", pkg.id);
      throw new ApiError("Failed to attach questions to package", 500, "DB_ERROR");
    }
  }

  let versionId: string | null = null;
  if (input.status === "published") {
    const version = await createPackageVersionSnapshot(
      pkg.id,
      input.duration_seconds,
      input.show_explanation_after_submit,
      scoringProfileId,
      questions
    );
    versionId = version.id;
    await admin
      .from("exam_packages")
      .update({ current_version_id: version.id })
      .eq("id", pkg.id);
  }

  await logAdminAction({
    actorUserId,
    action: "package.create",
    entityType: "exam_packages",
    entityId: pkg.id,
    metadata: { status: pkg.status, question_count: questions.length, version_id: versionId },
  });

  return { package: pkg, version_id: versionId };
}

export async function updatePackage(
  actorUserId: string,
  packageId: string,
  input: UpdatePackageInput
) {
  const admin = createAdminClient();
  const { data: existing, error: findErr } = await admin
    .from("exam_packages")
    .select(
      "id, duration_seconds, show_explanation_after_submit, scoring_profile_id, status, published_at"
    )
    .eq("id", packageId)
    .maybeSingle();

  if (findErr) throw new ApiError("Failed to load package", 500, "DB_ERROR");
  if (!existing) throw new ApiError("Package not found", 404, "NOT_FOUND");

  const nextStatus = input.status ?? existing.status;
  const nextDuration = input.duration_seconds ?? existing.duration_seconds;
  const nextShowExplanation =
    input.show_explanation_after_submit ?? existing.show_explanation_after_submit;
  const nextScoringProfileId =
    input.scoring_profile_id !== undefined
      ? input.scoring_profile_id
      : existing.scoring_profile_id ?? await getBaselineScoringProfileId();

  let composition = input.questions;
  if (!composition) {
    const { data: existingQs, error: qReadErr } = await admin
      .from("exam_package_questions")
      .select("question_id, position")
      .eq("package_id", packageId)
      .order("position", { ascending: true });
    if (qReadErr) throw new ApiError("Failed to load package questions", 500, "DB_ERROR");
    composition = existingQs ?? [];
  }

  if (nextStatus === "published") {
    if (composition.length === 0) {
      throw new ApiError(
        "Published package must include at least one question",
        400,
        "EMPTY_PACKAGE"
      );
    }
    await assertAllQuestionsPublished(composition.map((q) => q.question_id));
  }

  if (input.questions) {
    await admin.from("exam_package_questions").delete().eq("package_id", packageId);
    if (input.questions.length > 0) {
      const { error: insErr } = await admin.from("exam_package_questions").insert(
        input.questions.map((q) => ({
          package_id: packageId,
          question_id: q.question_id,
          position: q.position,
        }))
      );
      if (insErr) throw new ApiError("Failed to update package questions", 500, "DB_ERROR");
    }
  }

  const updateFields: Record<string, unknown> = {};
  if (input.title !== undefined) updateFields.title = input.title;
  if (input.description !== undefined) updateFields.description = input.description;
  if (input.duration_seconds !== undefined)
    updateFields.duration_seconds = input.duration_seconds;
  if (input.show_explanation_after_submit !== undefined)
    updateFields.show_explanation_after_submit = input.show_explanation_after_submit;
  if (input.scoring_profile_id !== undefined)
    updateFields.scoring_profile_id = input.scoring_profile_id;
  else if (nextStatus === "published" && !existing.scoring_profile_id && nextScoringProfileId)
    updateFields.scoring_profile_id = nextScoringProfileId;
  if (input.status !== undefined) updateFields.status = input.status;
  if (nextStatus === "published" && !existing.published_at) {
    updateFields.published_at = new Date().toISOString();
  }

  let versionId: string | null = null;
  if (nextStatus === "published") {
    const version = await createPackageVersionSnapshot(
      packageId,
      nextDuration,
      nextShowExplanation,
      nextScoringProfileId,
      composition
    );
    versionId = version.id;
    updateFields.current_version_id = version.id;
  }

  if (Object.keys(updateFields).length > 0) {
    const { error: updErr } = await admin
      .from("exam_packages")
      .update(updateFields)
      .eq("id", packageId);
    if (updErr) throw new ApiError("Failed to update package", 500, "DB_ERROR");
  }

  await logAdminAction({
    actorUserId,
    action: "package.update",
    entityType: "exam_packages",
    entityId: packageId,
    metadata: { status: nextStatus, version_id: versionId },
  });

  return { id: packageId, status: nextStatus, version_id: versionId };
}

/**
 * Adds one or more verified & published questions to a specific exam package
 * without affecting any other package version or creating duplicate links.
 */
export async function addQuestionsToPackage(
  actorUserId: string,
  packageId: string,
  questionIds: string[]
) {
  const uniqueIds = Array.from(new Set(questionIds));
  if (uniqueIds.length === 0) {
    throw new ApiError("Pilih minimal satu soal untuk dimasukkan ke paket", 400, "EMPTY_SELECTION");
  }

  const admin = createAdminClient();
  const { data: pkg, error: pkgErr } = await admin
    .from("exam_packages")
    .select(
      "id, title, status, duration_seconds, show_explanation_after_submit, scoring_profile_id"
    )
    .eq("id", packageId)
    .maybeSingle();

  if (pkgErr) throw new ApiError("Failed to load package", 500, "DB_ERROR");
  if (!pkg) throw new ApiError("Package not found", 404, "NOT_FOUND");

  const [{ data: questions, error: qErr }, { data: subjects, error: sErr }, { data: opts, error: oErr }, { data: keys, error: kErr }] =
    await Promise.all([
      admin
        .from("questions")
        .select("id, subject_id, status, review_status, question_image_path, source_number")
        .in("id", uniqueIds),
      admin.from("subjects").select("id, code"),
      admin
        .from("question_options")
        .select("id, question_id, option_label, option_weight")
        .in("question_id", uniqueIds),
      admin
        .from("question_answer_keys")
        .select("question_id, correct_option_id")
        .in("question_id", uniqueIds),
    ]);

  if (qErr || sErr || oErr || kErr) {
    throw new ApiError("Failed to validate selected questions", 500, "DB_ERROR");
  }
  if ((questions ?? []).length !== uniqueIds.length) {
    throw new ApiError("Sebagian soal tidak ditemukan di database", 400, "INVALID_QUESTION");
  }

  const codeById = new Map((subjects ?? []).map((s) => [s.id, s.code]));
  const optsByQ = new Map<string, Array<{ id: string; option_label: string; option_weight: number | null }>>();
  for (const o of opts ?? []) {
    const arr = optsByQ.get(o.question_id) ?? [];
    arr.push(o);
    optsByQ.set(o.question_id, arr);
  }
  const keyByQ = new Map((keys ?? []).map((k) => [k.question_id, k.correct_option_id]));

  const validationErrors: string[] = [];
  for (const q of questions ?? []) {
    const label = q.source_number ?? q.id.slice(0, 8);
    if (q.status !== "published" || q.review_status !== "TERVERIFIKASI") {
      validationErrors.push(`${label}: wajib berstatus published & TERVERIFIKASI`);
      continue;
    }
    const cat = codeById.get(q.subject_id) ?? "";
    const qOpts = optsByQ.get(q.id) ?? [];
    if (qOpts.length !== 5) {
      validationErrors.push(`${label}: jumlah opsi harus 5 (ditemukan ${qOpts.length})`);
      continue;
    }
    if (cat === "PRACTICAL") {
      const invalidWeight = qOpts.some(
        (o) => o.option_weight === null || o.option_weight === undefined || Number(o.option_weight) < 1 || Number(o.option_weight) > 5
      );
      if (invalidWeight) {
        validationErrors.push(`${label}: bobot TKP A–E harus lengkap (1–5)`);
      }
    } else {
      const correctId = keyByQ.get(q.id);
      if (!correctId || !qOpts.some((o) => o.id === correctId)) {
        validationErrors.push(`${label}: kunci jawaban belum valid`);
      }
    }
  }

  if (validationErrors.length > 0) {
    throw new ApiError(
      `Validasi soal gagal: ${validationErrors.slice(0, 5).join("; ")}`,
      400,
      "QUESTION_NOT_READY"
    );
  }

  const { data: existingLinks, error: linkErr } = await admin
    .from("exam_package_questions")
    .select("question_id, position")
    .eq("package_id", packageId)
    .order("position", { ascending: true });

  if (linkErr) throw new ApiError("Failed to read existing package questions", 500, "DB_ERROR");

  const existingSet = new Set((existingLinks ?? []).map((l) => l.question_id));
  const maxPosition = (existingLinks ?? []).reduce(
    (max, row) => Math.max(max, row.position),
    0
  );

  const toAdd = uniqueIds.filter((id) => !existingSet.has(id));
  const skippedCount = uniqueIds.length - toAdd.length;

  if (toAdd.length > 0) {
    const newRows = toAdd.map((question_id, idx) => ({
      package_id: packageId,
      question_id,
      position: maxPosition + idx + 1,
    }));
    const { error: insErr } = await admin.from("exam_package_questions").insert(newRows);
    if (insErr) {
      throw new ApiError("Failed to assign questions to package", 500, "DB_ERROR");
    }
  }

  const updatedComposition = [
    ...(existingLinks ?? []),
    ...toAdd.map((question_id, idx) => ({
      question_id,
      position: maxPosition + idx + 1,
    })),
  ];

  let versionId: string | null = null;
  if (pkg.status === "published" && toAdd.length > 0) {
    const scoringProfileId = pkg.scoring_profile_id ?? (await getBaselineScoringProfileId());
    const version = await createPackageVersionSnapshot(
      packageId,
      pkg.duration_seconds,
      pkg.show_explanation_after_submit,
      scoringProfileId,
      updatedComposition
    );
    versionId = version.id;
    await admin
      .from("exam_packages")
      .update({ current_version_id: version.id })
      .eq("id", packageId);
  }

  await logAdminAction({
    actorUserId,
    action: "package.assign_questions",
    entityType: "exam_packages",
    entityId: packageId,
    metadata: {
      added_count: toAdd.length,
      skipped_duplicates: skippedCount,
      total_questions: updatedComposition.length,
      version_id: versionId,
    },
  });

  return {
    packageId,
    packageTitle: pkg.title,
    addedCount: toAdd.length,
    skippedCount,
    totalQuestions: updatedComposition.length,
    versionId,
  };
}
