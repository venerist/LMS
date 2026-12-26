import { NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors/api-error";
import { midtransWebhookSchema } from "@/modules/payments/schemas";
import { processMidtransWebhook } from "@/modules/payments/service";

export async function POST(request: Request) {
  try {
    const parsed = midtransWebhookSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid webhook payload" }, { status: 400 });
    }

    const result = await processMidtransWebhook(parsed.data);
    return NextResponse.json(result);
  } catch (error) {
    return toErrorResponse(error, "Unable to process payment webhook");
  }
}
