import { requireUser } from "@/lib/auth";
import ExamRunner from "./exam-runner";

export default async function ExamPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ attemptId?: string }>;
}) {
  const { supabase } = await requireUser();
  const [{ id }, query] = await Promise.all([params, searchParams]);

  const { data: pkg } = await supabase
    .from("exam_packages")
    .select("title")
    .eq("id", id)
    .maybeSingle();

  return (
    <ExamRunner
      packageId={id}
      packageTitle={pkg?.title ?? "Simulasi Ujian"}
      initialAttemptId={query.attemptId ?? null}
    />
  );
}
