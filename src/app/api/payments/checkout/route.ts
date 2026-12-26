import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/security/guards";
import { toErrorResponse } from "@/lib/errors/api-error";
import { checkoutRequestSchema } from "@/modules/payments/schemas";
import { createCheckoutOrder } from "@/modules/payments/service";

export async function POST(request: Request) {
  try {
    const { user } = await requireApiUser();
    const parsed = checkoutRequestSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid checkout request" }, { status: 400 });
    }

    const result = await createCheckoutOrder(user.id, parsed.data.productId);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return toErrorResponse(error, "Unable to create checkout order");
  }
}
