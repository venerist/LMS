import { requireAdminPage } from "@/lib/auth";
import { listAdminQuestionsDetailed, listSubjects } from "@/modules/questions/service";
import { AdminQuestionBank } from "./question-bank-client";

export default async function AdminQuestionsPage() {
  await requireAdminPage();
  const [subjects, questionsPage] = await Promise.all([
    listSubjects(),
    listAdminQuestionsDetailed({ page: 1, pageSize: 200 }),
  ]);

  return (
    <AdminQuestionBank
      subjects={subjects}
      initialQuestions={questionsPage.items}
      totalCount={questionsPage.total}
    />
  );
}
