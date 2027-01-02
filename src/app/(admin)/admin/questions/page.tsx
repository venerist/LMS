import { requireAdminPage } from "@/lib/auth";
import { listAdminPackagesDetailed } from "@/modules/packages/service";
import { listAdminQuestionsDetailed, listSubjects } from "@/modules/questions/service";
import { AdminQuestionBank } from "./question-bank-client";

export default async function AdminQuestionsPage() {
  await requireAdminPage();
  const [subjects, questionsPage, packagesPage] = await Promise.all([
    listSubjects(),
    listAdminQuestionsDetailed({ page: 1, pageSize: 200 }),
    listAdminPackagesDetailed({ page: 1, pageSize: 50 }),
  ]);

  const packageOptions = packagesPage.items.map((pkg) => ({
    id: pkg.id,
    title: pkg.title,
    status: pkg.status,
    questionCount: pkg.question_ids.length,
  }));

  return (
    <AdminQuestionBank
      subjects={subjects}
      initialQuestions={questionsPage.items}
      totalCount={questionsPage.total}
      packages={packageOptions}
    />
  );
}
