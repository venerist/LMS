import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/security/guards";
import { toErrorResponse } from "@/lib/errors/api-error";
import { listResultHistoryForUser } from "@/modules/results/service";

const querySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(50).optional(),
});

export async function GET(request: Request) {
  try {
    const { supabase, user } = await requireApiUser();
    const url = new URL(request.url);
    const parsed = querySchema.safeParse({
      page: url.searchParams.get("page") ?? undefined,
      pageSize: url.searchParams.get("pageSize") ?? undefined,
    });
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid query parameters" }, { status: 400 });
    }

    const history = await listResultHistoryForUser(supabase, user.id, parsed.data);
    return NextResponse.json(history);
  } catch (error) {
    return toErrorResponse(error, "Unable to load result history");
  }
}
