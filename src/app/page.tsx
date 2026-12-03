import { Suspense } from "react";
import { getQuestions } from "@/lib/contentful";
import { Questionnaire } from "@/components/Questionnaire";
import { Stage } from "@/components/Stage";

export default function Page() {
  return (
    <Suspense fallback={<Stage scene="road" question="Loading questions…" />}>
      <Flow />
    </Suspense>
  );
}

async function Flow() {
  const questions = await getQuestions();
  return <Questionnaire questions={questions} />;
}
