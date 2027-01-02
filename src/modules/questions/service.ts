import { createAdminClient } from "@/lib/supabase/admin";
import { ApiError } from "@/lib/errors/api-error";
import { logAdminAction } from "@/lib/security/audit";
import type {
  CreateQuestionInput,
  CreateSubjectInput,
  CreateTopicInput,
  UpdateQuestionInput,
} from "./schemas";
import {
  findQuestionCsvDuplicates,
  resolveSubjectMappingErrors,
  validateQuestionCsv,
} from "./csv-import";

export async function listSubjects() {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("subjects")
    .select("id, code, name")
    .order("code", { ascending: true });

  if (error) throw new ApiError("Failed to load subjects", 500, "DB_ERROR");
  return data;
}

export async function createSubject(actorUserId: string, input: CreateSubjectInput) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("subjects")
    .insert({ code: input.code, name: input.name })
    .select("id, code, name")
    .single();

  if (error) {
    if (error.code === "23505") {
      throw new ApiError("Subject code already exists", 409, "CONFLICT");
    }
    throw new ApiError("Failed to create subject", 500, "DB_ERROR");
  }

  await logAdminAction({
    actorUserId,
    action: "subject.create",
    entityType: "subjects",
    entityId: data.id,
    metadata: { code: data.code },
  });

  return data;
}

export async function updateSubject(actorUserId: string, subjectId: string, input: CreateSubjectInput) {
  const { data, error } = await createAdminClient().from("subjects").update(input).eq("id", subjectId).select("id, code, name").maybeSingle();
  if (error) throw new ApiError("Failed to update subject", error.code === "23505" ? 409 : 500, error.code === "23505" ? "CONFLICT" : "DB_ERROR");
  if (!data) throw new ApiError("Subject not found", 404, "NOT_FOUND");
  await logAdminAction({ actorUserId, action: "subject.update", entityType: "subjects", entityId: subjectId, metadata: { code: data.code } });
  return data;
}

export async function deleteSubject(actorUserId: string, subjectId: string) {
  const { data, error } = await createAdminClient().from("subjects").delete().eq("id", subjectId).select("id").maybeSingle();
  if (error) throw new ApiError("Subject is in use and cannot be deleted", error.code === "23503" ? 409 : 500, error.code === "23503" ? "SUBJECT_IN_USE" : "DB_ERROR");
  if (!data) throw new ApiError("Subject not found", 404, "NOT_FOUND");
  await logAdminAction({ actorUserId, action: "subject.delete", entityType: "subjects", entityId: subjectId });
  return data;
}

export async function listTopics(subjectId?: string) {
  const admin = createAdminClient();
  let query = admin
    .from("topics")
    .select("id, subject_id, name, slug")
    .order("name", { ascending: true });

  if (subjectId) query = query.eq("subject_id", subjectId);

  const { data, error } = await query;
  if (error) throw new ApiError("Failed to load topics", 500, "DB_ERROR");
  return data;
}

export async function createTopic(actorUserId: string, input: CreateTopicInput) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("topics")
    .insert({
      subject_id: input.subject_id,
      name: input.name,
      slug: input.slug,
    })
    .select("id, subject_id, name, slug")
    .single();

  if (error) {
    if (error.code === "23505") {
      throw new ApiError("Topic slug already exists for this subject", 409, "CONFLICT");
    }
    throw new ApiError("Failed to create topic", 500, "DB_ERROR");
  }

  await logAdminAction({
    actorUserId,
    action: "topic.create",
    entityType: "topics",
    entityId: data.id,
    metadata: { subject_id: data.subject_id, slug: data.slug },
  });

  return data;
}

export async function updateTopic(actorUserId: string, topicId: string, input: CreateTopicInput) {
  const { data, error } = await createAdminClient().from("topics").update(input).eq("id", topicId).select("id, subject_id, name, slug").maybeSingle();
  if (error) throw new ApiError("Failed to update topic", error.code === "23505" ? 409 : 500, error.code === "23505" ? "CONFLICT" : "DB_ERROR");
  if (!data) throw new ApiError("Topic not found", 404, "NOT_FOUND");
  await logAdminAction({ actorUserId, action: "topic.update", entityType: "topics", entityId: topicId, metadata: { subject_id: data.subject_id, slug: data.slug } });
  return data;
}

export async function deleteTopic(actorUserId: string, topicId: string) {
  const { data, error } = await createAdminClient().from("topics").delete().eq("id", topicId).select("id").maybeSingle();
  if (error) throw new ApiError("Topic is in use and cannot be deleted", error.code === "23503" ? 409 : 500, error.code === "23503" ? "TOPIC_IN_USE" : "DB_ERROR");
  if (!data) throw new ApiError("Topic not found", 404, "NOT_FOUND");
  await logAdminAction({ actorUserId, action: "topic.delete", entityType: "topics", entityId: topicId });
  return data;
}

export async function listAdminQuestions(params: {
  page?: number;
  pageSize?: number;
  status?: string;
  subjectId?: string;
}) {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 20));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const admin = createAdminClient();
  let query = admin
    .from("questions")
    .select(
      "id, subject_id, topic_id, question_text, difficulty, points, status, review_status, review_note, created_at, updated_at",
      { count: "exact" }
    )
    .order("created_at", { ascending: false })
    .range(from, to);

  if (params.status) query = query.eq("status", params.status);
  if (params.subjectId) query = query.eq("subject_id", params.subjectId);

  const { data, error, count } = await query;
  if (error) throw new ApiError("Failed to load questions", 500, "DB_ERROR");

  return {
    items: data,
    page,
    pageSize,
    total: count ?? 0,
  };
}

export async function listAdminQuestionsDetailed(params: {
  page?: number;
  pageSize?: number;
  status?: string;
} = {}) {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(200, Math.max(1, params.pageSize ?? 200));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const admin = createAdminClient();
  let query = admin
    .from("questions")
    .select(
      "id, subject_id, topic_id, question_text, question_image_path, difficulty, points, status, review_status, review_note, source_file, source_number, updated_at",
      { count: "exact" }
    )
    .order("created_at", { ascending: false })
    .range(from, to);

  if (params.status) query = query.eq("status", params.status);

  const [{ data: questions, error, count }, { data: subjects, error: subjErr }] = await Promise.all([
    query,
    admin.from("subjects").select("id, code"),
  ]);
  if (error || subjErr) throw new ApiError("Failed to load questions", 500, "DB_ERROR");

  const rows = questions ?? [];
    // Generate temporary URLs for private question images.
  const imageUrlByPath = new Map<string, string>();

  const imagePaths = [
    ...new Set(
      rows
        .map((q) => q.question_image_path)
        .filter((path): path is string => Boolean(path))
    ),
  ];

  const imageResults = await Promise.all(
    imagePaths.map(async (path) => {
      const { data, error } = await admin.storage
        .from("question-media")
        .createSignedUrl(path, 60 * 60);

      if (error || !data?.signedUrl) return null;

      return { path, url: data.signedUrl };
    })
  );

  for (const result of imageResults) {
    if (result) {
      imageUrlByPath.set(result.path, result.url);
    }
  }
  const subjectCodeById = new Map((subjects ?? []).map((s) => [s.id, s.code]));
  const questionIds = rows.map((q) => q.id);

  type OptionRow = { id: string; question_id: string; option_label: "A" | "B" | "C" | "D" | "E"; option_text: string; option_weight: number | null };
  type KeyRow = { question_id: string; correct_option_id: string | null; explanation: string | null };

  const optionsByQuestion = new Map<string, OptionRow[]>();
  const keyByQuestion = new Map<string, KeyRow>();

  if (questionIds.length > 0) {
    const [{ data: options, error: optErr }, { data: keys, error: keyErr }] = await Promise.all([
      admin
        .from("question_options")
        .select("id, question_id, option_label, option_text, option_weight")
        .in("question_id", questionIds)
        .order("option_label", { ascending: true }),
      admin
        .from("question_answer_keys")
        .select("question_id, correct_option_id, explanation")
        .in("question_id", questionIds),
    ]);
    if (optErr || keyErr) throw new ApiError("Failed to load question details", 500, "DB_ERROR");

    for (const opt of (options ?? []) as OptionRow[]) {
      const bucket = optionsByQuestion.get(opt.question_id) ?? [];
      bucket.push(opt);
      optionsByQuestion.set(opt.question_id, bucket);
    }
    for (const k of (keys ?? []) as KeyRow[]) {
      keyByQuestion.set(k.question_id, k);
    }
  }

  const signedUrlByPath = new Map<string, string>();
  const uniquePaths = Array.from(
    new Set(
      rows
        .map((q) => q.question_image_path)
        .filter((p): p is string => Boolean(p && p.startsWith("questions/")))
    )
  );
  if (uniquePaths.length > 0) {
    const storage = admin.storage.from("question-media");
    await Promise.all(
      uniquePaths.map(async (path) => {
        const { data: signed } = await storage.createSignedUrl(path, 3600);
        if (signed?.signedUrl) signedUrlByPath.set(path, signed.signedUrl);
      })
    );
  }

  const items = rows.map((q) => {
    const opts = optionsByQuestion.get(q.id) ?? [];
    const key = keyByQuestion.get(q.id);
    const correctOptionLabel = opts.find((o) => o.id === key?.correct_option_id)?.option_label ?? null;
    return {
      id: q.id,
      subject_id: q.subject_id,
      subject_code: subjectCodeById.get(q.subject_id) ?? "",
      topic_id: q.topic_id,
      question_text: q.question_text,
      question_image_path: q.question_image_path,
      question_image_url: q.question_image_path
        ? (signedUrlByPath.get(q.question_image_path) ?? null)
        : null,
      difficulty: q.difficulty,
      points: Number(q.points),
      status: q.status as "draft" | "published" | "archived",
      review_status: q.review_status as "BELUM DIVERIFIKASI" | "PERBAIKI" | "TERVERIFIKASI",
      review_note: q.review_note,
      source_file: q.source_file,
      source_number: q.source_number !== null && q.source_number !== undefined ? String(q.source_number) : null,
      correct_option_label: correctOptionLabel,
      explanation: key?.explanation ?? null,
      updated_at: q.updated_at,
      options: opts.map((o) => ({
        id: o.id,
        option_label: o.option_label,
        option_text: o.option_text,
        option_weight: o.option_weight !== null && o.option_weight !== undefined ? Number(o.option_weight) : null,
      })),
    };
  });

  return { items, page, pageSize, total: count ?? 0 };
}

export async function getAdminQuestion(questionId: string) {
  const admin = createAdminClient();
  const { data: question, error } = await admin
    .from("questions")
    .select("id, subject_id, topic_id, question_text, question_image_path, difficulty, points, status, review_status, review_note, source_file, source_number")
    .eq("id", questionId)
    .maybeSingle();
  if (error) throw new ApiError("Failed to load question", 500, "DB_ERROR");
  if (!question) throw new ApiError("Question not found", 404, "NOT_FOUND");

  const [{ data: options, error: optionsError }, { data: key, error: keyError }] = await Promise.all([
    admin.from("question_options").select("id, option_label, option_text, option_weight").eq("question_id", questionId).order("option_label"),
    admin.from("question_answer_keys").select("correct_option_id, explanation").eq("question_id", questionId).maybeSingle(),
  ]);
  if (optionsError || keyError) throw new ApiError("Failed to load question details", 500, "DB_ERROR");
  const correctOptionLabel = options?.find((option) => option.id === key?.correct_option_id)?.option_label ?? null;
  return { ...question, options: options ?? [], correct_option_label: correctOptionLabel, explanation: key?.explanation ?? null };
}

export async function createQuestion(actorUserId: string, input: CreateQuestionInput) {
  const admin = createAdminClient();

  const { data: subject, error: subjectError } = await admin.from("subjects").select("code").eq("id", input.subject_id).maybeSingle();
  if (subjectError || !subject) throw new ApiError("Subject not found", 400, "INVALID_SUBJECT");
  if (input.status === "published" && input.review_status !== "TERVERIFIKASI") throw new ApiError("Only human-verified questions can be published", 400, "NOT_VERIFIED");
  if (input.status === "published" && subject.code === "PRACTICAL" && (input.options.length !== 5 || input.options.some((option) => option.option_weight === null || option.option_weight === undefined))) {
    throw new ApiError("PRACTICAL questions need points for all options before publishing", 400, "MISSING_OPTION_WEIGHTS");
  }
  if (input.status === "published" && subject.code !== "PRACTICAL" && !input.correct_option_label) throw new ApiError("GENERAL/LOGIC questions need one correct answer before publishing", 400, "MISSING_ANSWER_KEY");

  const { data: question, error: qError } = await admin
    .from("questions")
    .insert({
      subject_id: input.subject_id,
      topic_id: input.topic_id ?? null,
      question_text: input.question_text,
      question_image_path: input.question_image_path ?? null,
      difficulty: input.difficulty ?? null,
      points: input.points,
      status: input.status,
      review_status: input.review_status,
      review_note: input.review_note ?? null,
    })
    .select("id, subject_id, topic_id, question_text, difficulty, points, status, created_at")
    .single();

  if (qError || !question) {
    throw new ApiError("Failed to create question", 500, "DB_ERROR");
  }

  const { data: insertedOptions, error: optError } = await admin
    .from("question_options")
    .insert(
      input.options.map((opt) => ({
        question_id: question.id,
        option_label: opt.option_label,
        option_text: opt.option_text,
        option_weight: opt.option_weight ?? null,
      }))
    )
    .select("id, option_label, option_text, option_weight");

  if (optError || !insertedOptions) {
    await admin.from("questions").delete().eq("id", question.id);
    throw new ApiError("Failed to create question options", 500, "DB_ERROR");
  }

  if (input.correct_option_label || input.explanation) {
    const correctOption = insertedOptions.find(
      (o) => o.option_label === input.correct_option_label
    );
    if (input.correct_option_label && !correctOption) {
      await admin.from("questions").delete().eq("id", question.id);
      throw new ApiError("Correct option does not match provided options", 400, "INVALID_OPTION");
    }

    const { error: keyError } = await admin.from("question_answer_keys").insert({
      question_id: question.id,
      correct_option_id: correctOption?.id ?? null,
      explanation: input.explanation ?? null,
    });

    if (keyError) {
      await admin.from("questions").delete().eq("id", question.id);
      throw new ApiError("Failed to save answer key", 500, "DB_ERROR");
    }
  }

  await logAdminAction({
    actorUserId,
    action: "question.create",
    entityType: "questions",
    entityId: question.id,
    metadata: { subject_id: question.subject_id, status: question.status },
  });

  return { question, options: insertedOptions };
}

export async function updateQuestion(
  actorUserId: string,
  questionId: string,
  input: UpdateQuestionInput
) {
  const admin = createAdminClient();

  const { data: existing, error: findError } = await admin
    .from("questions")
    .select("id, status, subject_id, review_status")
    .eq("id", questionId)
    .maybeSingle();

  if (findError) throw new ApiError("Failed to load question", 500, "DB_ERROR");
  if (!existing) throw new ApiError("Question not found", 404, "NOT_FOUND");

  const nextStatus = input.status ?? existing.status;
  const nextReviewStatus = input.review_status ?? existing.review_status;
  const nextSubjectId = input.subject_id ?? existing.subject_id;
  const { data: subject, error: subjectError } = await admin.from("subjects").select("code").eq("id", nextSubjectId).maybeSingle();
  if (subjectError || !subject) throw new ApiError("Subject not found", 400, "INVALID_SUBJECT");
  if (nextStatus === "published" && nextReviewStatus !== "TERVERIFIKASI") {
    throw new ApiError("Only human-verified questions can be published", 400, "NOT_VERIFIED");
  }
  const { data: existingKey, error: keyReadError } = await admin
    .from("question_answer_keys")
    .select("question_id, correct_option_id")
    .eq("question_id", questionId)
    .maybeSingle();
  if (keyReadError) throw new ApiError("Failed to load answer key", 500, "DB_ERROR");

  if (input.options) {
    const { count, error: answerReadError } = await admin
      .from("exam_answers")
      .select("id", { count: "exact", head: true })
      .eq("question_id", questionId);
    if (answerReadError) throw new ApiError("Failed to verify question usage", 500, "DB_ERROR");
    if ((count ?? 0) > 0) {
      throw new ApiError("Options cannot be replaced after this question has been answered", 409, "OPTIONS_IN_USE");
    }
  }

  if (nextStatus === "published" && subject.code !== "PRACTICAL" && (input.correct_option_label === null || (!input.correct_option_label && (!existingKey || input.options)))) {
    throw new ApiError("GENERAL/LOGIC questions need one correct answer before publishing", 400, "MISSING_ANSWER_KEY");
  }
  if (nextStatus === "published" && subject.code === "PRACTICAL") {
    let weights: Array<number | null> | undefined;
    if (input.options) weights = input.options.map((option) => option.option_weight ?? null);
    else {
      const { data: currentOptions, error: currentOptionsError } = await admin.from("question_options").select("option_weight").eq("question_id", questionId);
      if (currentOptionsError) throw new ApiError("Failed to verify option points", 500, "DB_ERROR");
      weights = currentOptions?.map((option) => option.option_weight) ?? undefined;
    }
    if (!weights || weights.length !== 5 || weights.some((weight) => weight === null || weight === undefined)) {
      throw new ApiError("PRACTICAL questions need points for all five options before publishing", 400, "MISSING_OPTION_WEIGHTS");
    }
  }
  if (input.correct_option_label && !input.options) {
    const { data: existingOptions, error: optionReadError } = await admin
      .from("question_options")
      .select("option_label")
      .eq("question_id", questionId);
    if (optionReadError) throw new ApiError("Failed to load options", 500, "DB_ERROR");
    if (!existingOptions.some((option) => option.option_label === input.correct_option_label)) {
      throw new ApiError("correct_option_label does not match existing options", 400, "INVALID_OPTION");
    }
  }

  const updateFields: Record<string, unknown> = {};
  if (input.subject_id !== undefined) updateFields.subject_id = input.subject_id;
  if (input.topic_id !== undefined) updateFields.topic_id = input.topic_id;
  if (input.question_text !== undefined) updateFields.question_text = input.question_text;
  if (input.question_image_path !== undefined)
    updateFields.question_image_path = input.question_image_path;
  if (input.difficulty !== undefined) updateFields.difficulty = input.difficulty;
  if (input.points !== undefined) updateFields.points = input.points;
  if (input.status !== undefined) updateFields.status = input.status;
  if (input.review_status !== undefined) updateFields.review_status = input.review_status;
  if (input.review_note !== undefined) updateFields.review_note = input.review_note;

  if (Object.keys(updateFields).length > 0) {
    const { error: updError } = await admin
      .from("questions")
      .update(updateFields)
      .eq("id", questionId);

    if (updError) throw new ApiError("Failed to update question", 500, "DB_ERROR");
  }

  let latestOptions: Array<{ id: string; option_label: string; option_text: string; option_weight?: number | null }> | null = null;
  if (input.options) {
    const { error: keyDelErr } = await admin
      .from("question_answer_keys")
      .delete()
      .eq("question_id", questionId);
    if (keyDelErr) throw new ApiError("Failed to update answer key", 500, "DB_ERROR");

    const { error: delErr } = await admin
      .from("question_options")
      .delete()
      .eq("question_id", questionId);
    if (delErr) {
      throw new ApiError(
        "Cannot replace options that are already referenced by exam answers",
        409,
        "OPTIONS_IN_USE"
      );
    }

    const { data: inserted, error: insErr } = await admin
      .from("question_options")
      .insert(
        input.options.map((opt) => ({
          question_id: questionId,
          option_label: opt.option_label,
          option_text: opt.option_text,
          option_weight: opt.option_weight ?? null,
        }))
      )
      .select("id, option_label, option_text, option_weight");

    if (insErr || !inserted) throw new ApiError("Failed to replace options", 500, "DB_ERROR");
    latestOptions = inserted;
  }

  if (input.correct_option_label || input.explanation !== undefined || (input.options && input.explanation)) {
    let correctOptionId: string | null = null;
    if (!latestOptions) {
      const { data: existingOpts, error: optReadErr } = await admin
        .from("question_options")
        .select("id, option_label, option_text, option_weight")
        .eq("question_id", questionId);
      if (optReadErr) throw new ApiError("Failed to read options", 500, "DB_ERROR");
      latestOptions = existingOpts;
    }

    if (input.correct_option_label) {
      const targetOpt = latestOptions.find((o) => o.option_label === input.correct_option_label);
      if (!targetOpt) throw new ApiError("correct_option_label does not match existing options", 400, "INVALID_OPTION");
      correctOptionId = targetOpt.id;
    } else if (!input.options) {
      correctOptionId = existingKey?.correct_option_id ?? null;
    }

    const { error: keyUpsertErr } = await admin.from("question_answer_keys").upsert({
      question_id: questionId,
      correct_option_id: correctOptionId,
      explanation: input.explanation !== undefined ? input.explanation : null,
    });
    if (keyUpsertErr) throw new ApiError("Failed to save answer key", 500, "DB_ERROR");
  } else if (input.correct_option_label === null) {
    const { error: keyDeleteError } = await admin.from("question_answer_keys").delete().eq("question_id", questionId);
    if (keyDeleteError) throw new ApiError("Failed to clear answer key", 500, "DB_ERROR");
  }

  await logAdminAction({
    actorUserId,
    action: "question.update",
    entityType: "questions",
    entityId: questionId,
    metadata: { status: nextStatus, updated_fields: Object.keys(updateFields) },
  });

  return { id: questionId, status: nextStatus };
}

export async function importQuestionsFromCsv(
  actorUserId: string,
  csv: string,
  dryRun: boolean,
  options: { mode?: "strict" | "partial"; filename?: string } = {}
) {
  const mode = options.mode ?? "strict";
  const filename = options.filename?.trim() || "upload.csv";

  const parsed = validateQuestionCsv(csv);
  const csvDuplicates = findQuestionCsvDuplicates(parsed.validRows);
  const csvDuplicateNumbers = new Set(csvDuplicates.map((duplicate) => duplicate.rowNumber));
  const admin = createAdminClient();
  const { data: subjects, error: subjError } = await admin
    .from("subjects")
    .select("id, code");
  if (subjError) throw new ApiError("Failed to resolve subjects", 500, "DB_ERROR");

  const subjectMap = new Map(subjects.map((s) => [s.code.trim().toUpperCase(), s.id]));
  const subjectErrors = resolveSubjectMappingErrors(parsed.validRows, subjectMap.keys());
  const errors = [...parsed.errors, ...subjectErrors];

  // Strict Mode: reject the entire confirmed import if any validation error exists.
  if (!dryRun && mode === "strict" && errors.length > 0) {
    const historyId = await recordImportHistory({
      filename,
      actorUserId,
      importMode: mode,
      status: "rejected",
      totalRows: parsed.totalRows,
      validRows: Math.max(0, parsed.validRows.length - csvDuplicates.length),
      invalidRows: errors.length,
      duplicateRows: csvDuplicates.length,
      importedRows: 0,
      errorReport: errors,
      duplicateReport: csvDuplicates,
    });

    return {
      dryRun: false,
      mode,
      format: parsed.format,
      status: "rejected" as const,
      importId: historyId,
      totalRows: parsed.totalRows,
      validCount: Math.max(0, parsed.validRows.length - csvDuplicates.length),
      invalidCount: errors.length,
      rejectedCount: errors.length,
      duplicateCount: csvDuplicates.length,
      importedCount: 0,
      errors,
      duplicates: csvDuplicates,
      preview: [],
      importedIds: [] as string[],
    };
  }

  const importableRows = parsed.validRows.filter(
    (row) => subjectMap.has(row.subjectCode) && !csvDuplicateNumbers.has(row.rowNumber)
  );
  const rpcRows = importableRows.map((row) => {
    const correctOptionWeight = row.options.find(
      (option) => option.option_label === row.correctOptionLabel
    )?.option_weight;
    return {
      row_number: row.rowNumber,
      source_file: row.sourceFile,
      source_number: row.sourceNumber,
      subject_id: subjectMap.get(row.subjectCode),
      question_text: row.questionText,
      question_image_path: row.questionImagePath,
      question_points: row.subjectCode === "PRACTICAL" ? 0 : (correctOptionWeight ?? 5),
      review_status: row.reviewStatus,
      review_note: row.reviewNote,
      options: row.options.map((option) => ({
        option_label: option.option_label,
        option_text: option.option_text,
        option_weight: row.subjectCode === "PRACTICAL" ? option.option_weight : null,
      })),
      correct_option_label: row.correctOptionLabel,
      explanation: row.explanation,
    };
  });

  const { data, error } = await admin.rpc("import_question_bank_batch", {
    p_actor_user_id: actorUserId,
    p_rows: rpcRows,
    p_dry_run: dryRun,
    p_rejected_count: errors.length,
    p_pre_duplicate_count: csvDuplicates.length,
  });
  if (error) throw new ApiError("Transactional question import failed", 500, "IMPORT_FAILED");

  const result = data as {
    validCount: number;
    duplicateCount: number;
    duplicates: Array<{ index: number; reason: string }>;
    importedIds: string[];
  };
  const duplicateIndexes = new Set((result.duplicates ?? []).map((duplicate) => duplicate.index - 1));
  const preview = importableRows.filter((_row, index) => !duplicateIndexes.has(index)).slice(0, 20);
  const databaseDuplicateRows = (result.duplicates ?? []).map((duplicate) => {
    const row = importableRows[duplicate.index - 1];
    return { rowNumber: row?.rowNumber ?? duplicate.index, reason: duplicate.reason };
  });
  const duplicateRows = [...csvDuplicates, ...databaseDuplicateRows];
  const importedIds = result.importedIds ?? [];
  const importedCount = dryRun ? 0 : importedIds.length;
  const totalDuplicates = csvDuplicates.length + result.duplicateCount;
  const importStatus: "completed" | "partial" | "rejected" =
    errors.length > 0 || totalDuplicates > 0 ? "partial" : "completed";

  let importId: string | null = null;
  if (!dryRun) {
    importId = await recordImportHistory({
      filename,
      actorUserId,
      importMode: mode,
      status: importedCount === 0 && errors.length > 0 ? "rejected" : importStatus,
      totalRows: parsed.totalRows,
      validRows: result.validCount,
      invalidRows: errors.length,
      duplicateRows: totalDuplicates,
      importedRows: importedCount,
      errorReport: errors,
      duplicateReport: duplicateRows,
    });
  }

  return {
    dryRun,
    mode,
    format: parsed.format,
    status: dryRun ? ("preview" as const) : importStatus,
    importId,
    totalRows: parsed.totalRows,
    validCount: result.validCount,
    invalidCount: errors.length,
    rejectedCount: errors.length,
    duplicateCount: totalDuplicates,
    importedCount,
    errors,
    duplicates: duplicateRows,
    preview,
    importedIds,
  };
}

async function recordImportHistory(params: {
  filename: string;
  actorUserId: string;
  importMode: "strict" | "partial";
  status: "completed" | "partial" | "rejected" | "failed";
  totalRows: number;
  validRows: number;
  invalidRows: number;
  duplicateRows: number;
  importedRows: number;
  errorReport: Array<{ rowNumber: number; message: string }>;
  duplicateReport: Array<{ rowNumber: number; reason: string }>;
}): Promise<string | null> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("question_import_history")
    .insert({
      filename: params.filename,
      actor_user_id: params.actorUserId,
      import_mode: params.importMode,
      status: params.status,
      total_rows: params.totalRows,
      valid_rows: params.validRows,
      invalid_rows: params.invalidRows,
      duplicate_rows: params.duplicateRows,
      imported_rows: params.importedRows,
      error_report: params.errorReport,
      duplicate_report: params.duplicateReport,
    })
    .select("id")
    .single();

  // Gracefully ignore missing-table errors if migration has not yet been applied in Supabase.
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") return null;
    console.error("Failed to record question_import_history", { code: error.code });
    return null;
  }

  return data?.id ?? null;
}

export async function listQuestionImportHistory(params: { page?: number; pageSize?: number } = {}) {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(50, Math.max(1, params.pageSize ?? 20));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const admin = createAdminClient();
  const { data, error, count } = await admin
    .from("question_import_history")
    .select(
      "id, filename, actor_user_id, import_mode, status, total_rows, valid_rows, invalid_rows, duplicate_rows, imported_rows, error_report, duplicate_report, storage_path, created_at",
      { count: "exact" }
    )
    .order("created_at", { ascending: false })
    .range(from, to);

  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") {
      return { items: [], page, pageSize, total: 0, migrationPending: true };
    }
    throw new ApiError("Failed to load import history", 500, "DB_ERROR");
  }

  return { items: data ?? [], page, pageSize, total: count ?? 0, migrationPending: false };
}

export async function getQuestionImportHistoryById(id: string) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("question_import_history")
    .select(
      "id, filename, import_mode, status, total_rows, valid_rows, invalid_rows, duplicate_rows, imported_rows, error_report, duplicate_report, created_at"
    )
    .eq("id", id)
    .maybeSingle();

  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") {
      throw new ApiError("Import history table not migrated yet", 404, "NOT_FOUND");
    }
    throw new ApiError("Failed to load import history item", 500, "DB_ERROR");
  }
  if (!data) throw new ApiError("Import history record not found", 404, "NOT_FOUND");
  return data;
}
