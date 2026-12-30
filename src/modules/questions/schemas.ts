import { z } from "zod";

export const OPTION_LABELS = ["A", "B", "C", "D", "E"] as const;
export const QUESTION_STATUSES = ["draft", "published", "archived"] as const;

export const optionLabelSchema = z.enum(OPTION_LABELS);
export const questionStatusSchema = z.enum(QUESTION_STATUSES);
export const reviewStatusSchema = z.enum(["BELUM DIVERIFIKASI", "PERBAIKI", "TERVERIFIKASI"]);
const questionImagePathSchema = z.string().trim().max(500).regex(/^questions\/[a-f0-9-]+\.(jpg|png|webp)$/i);

export const createSubjectSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(32)
    .transform((v) => v.toUpperCase())
    .refine((v) => /^[A-Z0-9_]+$/.test(v), "Code must contain only A-Z, 0-9, or _"),
  name: z.string().trim().min(2).max(120),
});

export const createTopicSchema = z.object({
  subject_id: z.string().uuid(),
  name: z.string().trim().min(2).max(120),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .transform((v) => v.toLowerCase())
    .refine((v) => /^[a-z0-9-]+$/.test(v), "Slug must contain only a-z, 0-9, or -"),
});

export const questionOptionInputSchema = z.object({
  option_label: optionLabelSchema,
  option_text: z.string().trim().min(1).max(2000),
  option_weight: z.number().min(0).max(1000).nullable().optional(),
});

export const createQuestionSchema = z
  .object({
    subject_id: z.string().uuid(),
    topic_id: z.string().uuid().nullable().optional(),
    question_text: z.string().trim().min(5).max(10000),
    question_image_path: questionImagePathSchema.nullable().optional(),
    difficulty: z.number().int().min(1).max(5).nullable().optional(),
    points: z.number().min(0).max(1000).default(1),
    status: questionStatusSchema.default("draft"),
    review_status: reviewStatusSchema.default("BELUM DIVERIFIKASI"),
    review_note: z.string().trim().max(10000).nullable().optional(),
    options: z.array(questionOptionInputSchema).min(2).max(5),
    correct_option_label: optionLabelSchema.nullable().optional(),
    explanation: z.string().trim().max(10000).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    const labels = data.options.map((o) => o.option_label);
    const uniqueLabels = new Set(labels);
    if (uniqueLabels.size !== labels.length) {
      ctx.addIssue({
        code: "custom",
        path: ["options"],
        message: "Option labels must be unique",
      });
    }

    if (data.correct_option_label && !uniqueLabels.has(data.correct_option_label)) {
      ctx.addIssue({
        code: "custom",
        path: ["correct_option_label"],
        message: "correct_option_label must match one of the provided options",
      });
    }

    if (data.status === "published" && data.review_status !== "TERVERIFIKASI") {
      ctx.addIssue({ code: "custom", path: ["review_status"], message: "Only human-verified questions can be published" });
    }
  });

export const updateQuestionSchema = z
  .object({
    subject_id: z.string().uuid().optional(),
    topic_id: z.string().uuid().nullable().optional(),
    question_text: z.string().trim().min(5).max(10000).optional(),
    question_image_path: questionImagePathSchema.nullable().optional(),
    difficulty: z.number().int().min(1).max(5).nullable().optional(),
    points: z.number().min(0).max(1000).optional(),
    status: questionStatusSchema.optional(),
    review_status: reviewStatusSchema.optional(),
    review_note: z.string().trim().max(10000).nullable().optional(),
    options: z.array(questionOptionInputSchema).min(2).max(5).optional(),
    correct_option_label: optionLabelSchema.nullable().optional(),
    explanation: z.string().trim().max(10000).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.options) {
      const labels = data.options.map((o) => o.option_label);
      const uniqueLabels = new Set(labels);
      if (uniqueLabels.size !== labels.length) {
        ctx.addIssue({
          code: "custom",
          path: ["options"],
          message: "Option labels must be unique",
        });
      }
      if (data.correct_option_label && !uniqueLabels.has(data.correct_option_label)) {
        ctx.addIssue({
          code: "custom",
          path: ["correct_option_label"],
          message: "correct_option_label must match one of the provided options",
        });
      }
    }
  });

export const csvImportModeSchema = z.enum(["strict", "partial"]);

export const csvImportRequestSchema = z.object({
  csv: z.string().min(1).max(5_000_000),
  dryRun: z.boolean().default(true),
  mode: csvImportModeSchema.default("strict"),
  filename: z.string().trim().min(1).max(200).optional(),
});

export type CsvImportMode = z.infer<typeof csvImportModeSchema>;

export type CreateSubjectInput = z.infer<typeof createSubjectSchema>;
export type CreateTopicInput = z.infer<typeof createTopicSchema>;
export type CreateQuestionInput = z.infer<typeof createQuestionSchema>;
export type UpdateQuestionInput = z.infer<typeof updateQuestionSchema>;
