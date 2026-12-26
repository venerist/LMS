import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/security/guards";
import { toErrorResponse } from "@/lib/errors/api-error";
import { createTopicSchema } from "@/modules/questions/schemas";
import { createTopic, listTopics } from "@/modules/questions/service";

const querySchema = z.object({
  subjectId: z.string().uuid().optional(),
});

export async function GET(request: Request) {
  try {
    await requireAdmin();
    const url = new URL(request.url);
    const parsed = querySchema.safeParse({
      subjectId: url.searchParams.get("subjectId") ?? undefined,
    });
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid query parameters" }, { status: 400 });
    }
    const topics = await listTopics(parsed.data.subjectId);
    return NextResponse.json({ topics });
  } catch (error) {
    return toErrorResponse(error, "Unable to load topics");
  }
}

export async function POST(request: Request) {
  try {
    const { user } = await requireAdmin();
    const parsed = createTopicSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
    }
    const topic = await createTopic(user.id, parsed.data);
    return NextResponse.json({ topic }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error, "Unable to create topic");
  }
}
