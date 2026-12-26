import { createAdminClient } from "@/lib/supabase/admin";
import { ApiError } from "@/lib/errors/api-error";
import { logAdminAction } from "@/lib/security/audit";
import type {
  CreateQuestionInput,
  CreateSubjectInput,
  CreateTopicInput,
  UpdateQuestionInput,
} from "./schemas";
import { validateQuestionCsv } from "./csv-import";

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
      "id, subject_id, topic_id, question_text, difficulty, points, status, created_at, updated_at",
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

export async function createQuestion(actorUserId: string, input: CreateQuestionInput) {
  const admin = createAdminClient();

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
      }))
    )
    .select("id, option_label, option_text");

  if (optError || !insertedOptions) {
    await admin.from("questions").delete().eq("id", question.id);
    throw new ApiError("Failed to create question options", 500, "DB_ERROR");
  }

  if (input.correct_option_label) {
    const correctOption = insertedOptions.find(
      (o) => o.option_label === input.correct_option_label
    );
    if (!correctOption) {
      await admin.from("questions").delete().eq("id", question.id);
      throw new ApiError("Correct option does not match provided options", 400, "INVALID_OPTION");
    }

    const { error: keyError } = await admin.from("question_answer_keys").insert({
      question_id: question.id,
      correct_option_id: correctOption.id,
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
    .select("id, status")
    .eq("id", questionId)
    .maybeSingle();

  if (findError) throw new ApiError("Failed to load question", 500, "DB_ERROR");
  if (!existing) throw new ApiError("Question not found", 404, "NOT_FOUND");

  const nextStatus = input.status ?? existing.status;
  if (nextStatus === "published" && !input.correct_option_label) {
    const { data: existingKey } = await admin
      .from("question_answer_keys")
      .select("question_id")
      .eq("question_id", questionId)
      .maybeSingle();

    if (!existingKey) {
      throw new ApiError(
        "Cannot publish a question without an answer key",
        400,
        "MISSING_ANSWER_KEY"
      );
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

  if (Object.keys(updateFields).length > 0) {
    const { error: updError } = await admin
      .from("questions")
      .update(updateFields)
      .eq("id", questionId);

    if (updError) throw new ApiError("Failed to update question", 500, "DB_ERROR");
  }

  let latestOptions: Array<{ id: string; option_label: string; option_text: string }> | null = null;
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
        }))
      )
      .select("id, option_label, option_text");

    if (insErr || !inserted) throw new ApiError("Failed to replace options", 500, "DB_ERROR");
    latestOptions = inserted;
  }

  if (input.correct_option_label) {
    if (!latestOptions) {
      const { data: existingOpts, error: optReadErr } = await admin
        .from("question_options")
        .select("id, option_label, option_text")
        .eq("question_id", questionId);
      if (optReadErr) throw new ApiError("Failed to read options", 500, "DB_ERROR");
      latestOptions = existingOpts;
    }

    const targetOpt = latestOptions.find(
      (o) => o.option_label === input.correct_option_label
    );
    if (!targetOpt) {
      throw new ApiError("correct_option_label does not match existing options", 400, "INVALID_OPTION");
    }

    const { error: keyUpsertErr } = await admin.from("question_answer_keys").upsert({
      question_id: questionId,
      correct_option_id: targetOpt.id,
      explanation: input.explanation ?? null,
    });
    if (keyUpsertErr) throw new ApiError("Failed to save answer key", 500, "DB_ERROR");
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
  dryRun: boolean
) {
  const parsed = validateQuestionCsv(csv);
  if (dryRun || parsed.errors.length > 0) {
    return {
      dryRun,
      validCount: parsed.validRows.length,
      errorCount: parsed.errors.length,
      errors: parsed.errors,
      preview: parsed.validRows.slice(0, 10),
      importedIds: [] as string[],
    };
  }

  const admin = createAdminClient();
  const { data: subjects, error: subjError } = await admin
    .from("subjects")
    .select("id, code");
  if (subjError) throw new ApiError("Failed to resolve subjects", 500, "DB_ERROR");

  const subjectMap = new Map(subjects.map((s) => [s.code.toUpperCase(), s.id]));
  const { data: topics, error: topicError } = await admin
    .from("topics")
    .select("id, subject_id, slug");
  if (topicError) throw new ApiError("Failed to resolve topics", 500, "DB_ERROR");

  const importedIds: string[] = [];
  const rowErrors: Array<{ rowNumber: number; message: string }> = [];

  for (const row of parsed.validRows) {
    const subjectId = subjectMap.get(row.subjectCode);
    if (!subjectId) {
      rowErrors.push({
        rowNumber: row.rowNumber,
        message: `Unknown subject_code: ${row.subjectCode}`,
      });
      continue;
    }

    const topicId = row.topicSlug
      ? (topics.find((t) => t.subject_id === subjectId && t.slug === row.topicSlug)?.id ?? null)
      : null;

    const created = await createQuestion(actorUserId, {
      subject_id: subjectId,
      topic_id: topicId,
      question_text: row.questionText,
      difficulty: row.difficulty,
      points: row.points,
      status: "draft",
      options: row.options,
      correct_option_label: row.correctOptionLabel,
      explanation: row.explanation,
    });
    importedIds.push(created.question.id);
  }

  await logAdminAction({
    actorUserId,
    action: "question.csv_import",
    entityType: "questions",
    metadata: { imported_count: importedIds.length, error_count: rowErrors.length },
  });

  return {
    dryRun: false,
    validCount: parsed.validRows.length,
    errorCount: rowErrors.length,
    errors: rowErrors,
    preview: [],
    importedIds,
  };
}
