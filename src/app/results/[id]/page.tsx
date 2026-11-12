import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Result } from "@/components/Result";
import { getRun } from "@/lib/runs";

export default function Page(props: PageProps<"/results/[id]">) {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-12 sm:py-20">
      <h1 className="text-3xl font-semibold tracking-tight">VPP Resource Finder</h1>
      <div className="mt-10">
        <Suspense fallback={<p className="text-sm text-zinc-500">Loading…</p>}>
          <Load params={props.params} />
        </Suspense>
      </div>
    </main>
  );
}

async function Load({ params }: { params: PageProps<"/results/[id]">["params"] }) {
  const run = await getRun((await params).id);
  if (!run) notFound();
  return <Result run={run} />;
}
