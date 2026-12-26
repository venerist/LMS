import { z } from "zod";

export const EXAM_STATUSES = ["draft", "published", "archived"] as const;
export const examStatusSchema = z.enum(EXAM_STATUSES);

export const packageQuestionItemSchema = z.object({
  question_id: z.string().uuid(),
  position: z.number().int().min(1),
});

export const createPackageSchema = z
  .object({
    title: z.string().trim().min(3).max(200),
    description: z.string().trim().max(2000).nullable().optional(),
    duration_seconds: z.number().int().min(60).max(14400).default(6000),
    is_free: z.boolean().default(false),
    show_explanation_after_submit: z.boolean().default(false),
    scoring_profile_id: z.string().uuid().nullable().optional(),
    status: examStatusSchema.default("draft"),
    questions: z.array(packageQuestionItemSchema).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.questions) {
      const qIds = new Set(data.questions.map((q) => q.question_id));
      const positions = new Set(data.questions.map((q) => q.position));
      if (qIds.size !== data.questions.length) {
        ctx.addIssue({
          code: "custom",
          path: ["questions"],
          message: "Duplicate question_id in package composition",
        });
      }
      if (positions.size !== data.questions.length) {
        ctx.addIssue({
          code: "custom",
          path: ["questions"],
          message: "Duplicate position in package composition",
        });
      }
    }

    if (data.status === "published" && (!data.questions || data.questions.length === 0)) {
      ctx.addIssue({
        code: "custom",
        path: ["questions"],
        message: "Published package must include at least one question",
      });
    }
  });

export const updatePackageSchema = z
  .object({
    title: z.string().trim().min(3).max(200).optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    duration_seconds: z.number().int().min(60).max(14400).optional(),
    is_free: z.boolean().optional(),
    show_explanation_after_submit: z.boolean().optional(),
    scoring_profile_id: z.string().uuid().nullable().optional(),
    status: examStatusSchema.optional(),
    questions: z.array(packageQuestionItemSchema).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.questions) {
      const qIds = new Set(data.questions.map((q) => q.question_id));
      const positions = new Set(data.questions.map((q) => q.position));
      if (qIds.size !== data.questions.length) {
        ctx.addIssue({
          code: "custom",
          path: ["questions"],
          message: "Duplicate question_id in package composition",
        });
      }
      if (positions.size !== data.questions.length) {
        ctx.addIssue({
          code: "custom",
          path: ["questions"],
          message: "Duplicate position in package composition",
        });
      }
    }
  });

export type CreatePackageInput = z.infer<typeof createPackageSchema>;
export type UpdatePackageInput = z.infer<typeof updatePackageSchema>;
