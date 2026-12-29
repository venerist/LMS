import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/security/guards";
import { logAdminAction } from "@/lib/security/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { ApiError, toErrorResponse } from "@/lib/errors/api-error";
import { isAllowedOrigin } from "@/lib/security/origin";
import { getPublicEnv } from "@/lib/env";

const bodySchema = z.object({ role: z.enum(["student", "admin"]) });

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ userId: string }> }
) {
  try {
    const expectedOrigin = getPublicEnv().NEXT_PUBLIC_APP_URL ?? new URL(request.url).origin;
    if (!isAllowedOrigin(request.headers.get("origin"), expectedOrigin)) {
      throw new ApiError("Origin not allowed", 403, "ORIGIN_NOT_ALLOWED");
    }
    const actor = await requireAdmin();
    const { userId } = await params;
    const parsed = bodySchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid role" }, { status: 400 });
    if (userId === actor.user.id) {
      throw new ApiError("Admins cannot change their own role", 400, "SELF_ROLE_CHANGE");
    }

    const admin = createAdminClient();
    const { data: target, error: findError } = await admin
      .from("user_roles")
      .select("user_id, role")
      .eq("user_id", userId)
      .maybeSingle();
    if (findError) throw new ApiError("Failed to load user role", 500, "DB_ERROR");
    if (!target) throw new ApiError("User not found", 404, "NOT_FOUND");

    const { error } = await admin.from("user_roles").update({ role: parsed.data.role }).eq("user_id", userId);
    if (error) throw new ApiError("Failed to update user role", 500, "DB_ERROR");

    await logAdminAction({
      actorUserId: actor.user.id,
      action: "user.role.update",
      entityType: "user_roles",
      entityId: userId,
      metadata: { from: target.role, to: parsed.data.role },
    });
    return NextResponse.json({ user_id: userId, role: parsed.data.role });
  } catch (error) {
    return toErrorResponse(error, "Unable to update user role");
  }
}
