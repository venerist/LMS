import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/security/guards";
import { toErrorResponse } from "@/lib/errors/api-error";
import { csvImportModeSchema, csvImportRequestSchema } from "@/modules/questions/schemas";
import { importQuestionsFromCsv } from "@/modules/questions/service";
import { userRateLimitResponse } from "@/lib/security/rate-limit";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

export async function POST(request: Request) {
  try {
    const { user } = await requireAdmin();
    const limited = userRateLimitResponse({
      userId: user.id,
      action: "question-import",
      limit: 10,
      windowMs: 60_000,
    });
    if (limited) return limited;

    const contentType = request.headers.get("content-type") ?? "";
    let csv: string;
    let dryRun = true;
    let mode: "strict" | "partial" = "strict";
    let filename = "upload.csv";

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file");
      if (!(file instanceof File)) {
        return NextResponse.json({ error: "CSV file is required" }, { status: 400 });
      }
      if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
        return NextResponse.json(
          { error: "CSV file must be between 1 byte and 5 MB" },
          { status: 400 }
        );
      }
      const lowerName = file.name.toLowerCase();
      if (!lowerName.endsWith(".csv") && file.type && !file.type.includes("csv") && file.type !== "text/plain") {
        return NextResponse.json({ error: "Only .csv files are accepted" }, { status: 400 });
      }

      csv = await file.text();
      filename = file.name.slice(0, 200);
      dryRun = formData.get("dryRun") !== "false";
      const parsedMode = csvImportModeSchema.safeParse(formData.get("mode") ?? "strict");
      if (!parsedMode.success) {
        return NextResponse.json({ error: "Invalid import mode" }, { status: 400 });
      }
      mode = parsedMode.data;
    } else {
      const parsed = csvImportRequestSchema.safeParse(await request.json().catch(() => null));
      if (!parsed.success) {
        return NextResponse.json({ error: "Invalid CSV import request" }, { status: 400 });
      }
      csv = parsed.data.csv;
      dryRun = parsed.data.dryRun;
      mode = parsed.data.mode;
      filename = parsed.data.filename ?? "upload.csv";
    }

    const result = await importQuestionsFromCsv(user.id, csv, dryRun, { mode, filename });

    if (!dryRun && result.status === "rejected") {
      return NextResponse.json(result, { status: 422 });
    }

    return NextResponse.json(result);
  } catch (error) {
    return toErrorResponse(error, "Unable to process CSV import");
  }
}
