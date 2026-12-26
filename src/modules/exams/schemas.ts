import { z } from "zod";

export const uuidParamSchema = z.string().uuid();

export const questionsQuerySchema = z.object({
  attemptId: z.string().uuid(),
});

export const saveAnswerSchema = z.object({
  attemptId: z.string().uuid(),
  questionId: z.string().uuid(),
  optionId: z.string().uuid().nullable(),
});

export const submitAttemptSchema = z.object({
  attemptId: z.string().uuid(),
});
