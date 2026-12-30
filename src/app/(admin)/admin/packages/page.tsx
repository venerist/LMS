import { requireAdminPage } from "@/lib/auth";
import { listAdminPackagesDetailed } from "@/modules/packages/service";
import { listAdminQuestionsDetailed } from "@/modules/questions/service";
import { AdminPackageComposer } from "./package-manager";

export default async function AdminPackagesPage() {
  await requireAdminPage();
  const [packagesPage, questionsPage] = await Promise.all([
    listAdminPackagesDetailed({ page: 1, pageSize: 50 }),
    listAdminQuestionsDetailed({ page: 1, pageSize: 200, status: "published" }),
  ]);

  const availableQuestions = questionsPage.items.map((q) => ({
    id: q.id,
    subject_code: q.subject_code,
    question_text: q.question_text,
    source_file: q.source_file,
    source_number: q.source_number,
  }));

  return (
    <AdminPackageComposer
      initialPackages={packagesPage.items}
      availableQuestions={availableQuestions}
    />
  );
}
