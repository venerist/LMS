import { z } from "zod";

export const checkoutRequestSchema = z.object({
  productId: z.string().uuid(),
});

export const midtransWebhookSchema = z.object({
  order_id: z.string().min(1).max(100),
  status_code: z.string().min(1).max(10),
  gross_amount: z.string().min(1).max(32),
  signature_key: z.string().min(32).max(256),
  transaction_status: z.string().min(1).max(40),
  transaction_id: z.string().min(1).max(100).optional(),
  fraud_status: z.string().max(40).optional(),
  currency: z.string().max(10).optional(),
});

export type MidtransWebhookPayload = z.infer<typeof midtransWebhookSchema>;
