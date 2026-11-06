import { Suspense } from "react";
import { getQuestions } from "@/lib/contentful";
import { Questionnaire } from "@/components/Questionnaire";

export default function Page() {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-12 sm:py-20">
      <h1 className="text-3xl font-semibold tracking-tight">VPP Resource Finder</h1>
      <p className="mt-2 text-zinc-600 dark:text-zinc-400">
        Answer a few questions and we&apos;ll find the right Virtual Power Plant resources for you.
      </p>
      <div className="mt-10">
        <Suspense fallback={<p className="text-sm text-zinc-500">Loading questions…</p>}>
          <Flow />
        </Suspense>
      </div>
    </main>
  );
}

async function Flow() {
  const questions = await getQuestions();
  return <Questionnaire questions={questions} />;
}
