import { requireUser } from "@/lib/auth";
import ExamRunner from "./exam-runner";

export default async function ExamPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ attemptId?: string }> }) {
  await requireUser();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  return <main className="mx-auto max-w-4xl px-6 py-10"><ExamRunner packageId={id} initialAttemptId={query.attemptId ?? null} /></main>;
}
