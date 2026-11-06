"use client";

import { useState } from "react";
import type { Question } from "@/lib/contentful";
import type { Profile } from "@/lib/profile";
import { US_STATES } from "@/lib/states";
import type { Mode } from "@/lib/agent";
import { Result } from "./Result";

type Step = { kind: "mode" } | { kind: "state" } | { kind: "question"; index: number } | { kind: "result" };

export function Questionnaire({ questions }: { questions: Question[] }) {
  const [mode, setMode] = useState<Mode>("summary");
  const [state, setState] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [step, setStep] = useState<Step>({ kind: "mode" });

  const restart = () => {
    setState(null);
    setAnswers({});
    setStep({ kind: "mode" });
  };

  if (step.kind === "result") {
    const profile: Profile = {
      state,
      answers: questions
        .map((q) => ({ question: q.text, answer: (answers[q.id] ?? []).filter(Boolean).join(", ") }))
        .filter((a) => a.answer),
    };
    return <Result profile={profile} mode={mode} onRestart={restart} />;
  }

  if (step.kind === "mode") {
    return (
      <div className="space-y-4">
        <h2 className="text-lg font-medium">What would you like back?</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <ModeCard
            selected={mode === "links"}
            onClick={() => setMode("links")}
            title="Just the links"
            body="A short list of the most relevant resources, picked for your situation."
          />
          <ModeCard
            selected={mode === "summary"}
            onClick={() => setMode("summary")}
            title="Summary + links"
            body="A plain-language synopsis of what the resources say, with citations."
          />
        </div>
        <PrimaryButton onClick={() => setStep({ kind: "state" })}>Start</PrimaryButton>
      </div>
    );
  }

  if (step.kind === "state") {
    const next = () => setStep(questions.length ? { kind: "question", index: 0 } : { kind: "result" });
    return (
      <div className="space-y-6">
        <h2 className="text-xl font-medium">Which state are you in?</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          We&apos;ll favor resources for your state, but national ones are included too.
        </p>
        <select
          className="w-full rounded-lg border border-zinc-300 bg-white p-3 dark:border-zinc-700 dark:bg-zinc-900"
          value={state ?? ""}
          onChange={(e) => setState(e.target.value || null)}
        >
          <option value="">Not sure / not state specific</option>
          {US_STATES.map((s) => (
            <option key={s.code} value={s.code}>
              {s.name}
            </option>
          ))}
        </select>
        <div className="flex items-center justify-between">
          <button type="button" onClick={() => setStep({ kind: "mode" })} className="text-sm text-zinc-500 hover:underline">
            Back
          </button>
          <PrimaryButton onClick={next}>Next</PrimaryButton>
        </div>
      </div>
    );
  }

  const q = questions[step.index];
  const selected = answers[q.id] ?? [];
  const isLast = step.index === questions.length - 1;
  const next = () => setStep(isLast ? { kind: "result" } : { kind: "question", index: step.index + 1 });
  const back = () =>
    setStep(step.index === 0 ? { kind: "state" } : { kind: "question", index: step.index - 1 });

  const toggle = (value: string) => {
    setAnswers((prev) => {
      const current = prev[q.id] ?? [];
      const nextValues = q.allowMultiple
        ? current.includes(value)
          ? current.filter((v) => v !== value)
          : [...current, value]
        : [value];
      return { ...prev, [q.id]: nextValues };
    });
  };

  return (
    <div className="space-y-6">
      <p className="text-xs uppercase tracking-wide text-zinc-500">
        Question {step.index + 1} of {questions.length}
      </p>
      <h2 className="text-xl font-medium">{q.text}</h2>
      {q.helpText && <p className="text-sm text-zinc-600 dark:text-zinc-400">{q.helpText}</p>}

      {q.options.length ? (
        <div className="grid gap-2">
          {q.options.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => toggle(opt)}
              className={`rounded-lg border px-4 py-3 text-left transition ${
                selected.includes(opt)
                  ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                  : "border-zinc-300 hover:border-zinc-500 dark:border-zinc-700"
              }`}
            >
              {opt}
            </button>
          ))}
        </div>
      ) : (
        <textarea
          className="w-full rounded-lg border border-zinc-300 bg-white p-3 dark:border-zinc-700 dark:bg-zinc-900"
          rows={3}
          value={selected[0] ?? ""}
          onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: [e.target.value] }))}
          placeholder="Type your answer"
        />
      )}

      <div className="flex items-center justify-between">
        <button type="button" onClick={back} className="text-sm text-zinc-500 hover:underline">
          Back
        </button>
        <div className="flex gap-2">
          <button type="button" onClick={next} className="text-sm text-zinc-500 hover:underline">
            Skip
          </button>
          <PrimaryButton onClick={next} disabled={selected.filter(Boolean).length === 0}>
            {isLast ? "Find resources" : "Next"}
          </PrimaryButton>
        </div>
      </div>
    </div>
  );
}

function ModeCard(props: { selected: boolean; onClick: () => void; title: string; body: string }) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      className={`rounded-lg border p-4 text-left transition ${
        props.selected
          ? "border-zinc-900 ring-2 ring-zinc-900 dark:border-zinc-100 dark:ring-zinc-100"
          : "border-zinc-300 hover:border-zinc-500 dark:border-zinc-700"
      }`}
    >
      <div className="font-medium">{props.title}</div>
      <div className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{props.body}</div>
    </button>
  );
}

export function PrimaryButton(props: {
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      disabled={props.disabled}
      className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-700 disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
    >
      {props.children}
    </button>
  );
}
