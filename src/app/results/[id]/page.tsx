import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Result } from "@/components/Result";
import { Stage } from "@/components/Stage";
import { getRun } from "@/lib/runs";

export default function Page(props: PageProps<"/results/[id]">) {
  return (
    <Stage scene="destination" question="You've arrived!">
      <Suspense fallback={<p className="status">Loading…</p>}>
        <Load params={props.params} />
      </Suspense>
    </Stage>
  );
}

async function Load({ params }: { params: PageProps<"/results/[id]">["params"] }) {
  const run = await getRun((await params).id);
  if (!run) notFound();
  return <Result run={run} />;
}
