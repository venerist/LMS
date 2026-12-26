import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/security/guards";
import { toErrorResponse } from "@/lib/errors/api-error";
import { listPublishedPackagesForUser } from "@/modules/packages/service";

export async function GET() {
  try {
    const { supabase, user } = await requireApiUser();
    const packages = await listPublishedPackagesForUser(supabase, user.id);
    return NextResponse.json({ packages });
  } catch (error) {
    return toErrorResponse(error, "Unable to load exam packages");
  }
}
