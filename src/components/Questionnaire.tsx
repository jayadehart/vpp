"use client";

import Image from "next/image";
import { useState, useTransition } from "react";
import { startRun } from "@/app/actions";
import type { Question } from "@/lib/contentful";
import type { Mode, Profile } from "@/lib/profile";
import { US_STATES } from "@/lib/states";
import { Check, Sign, Stage } from "./Stage";

type Step = { kind: "mode" } | { kind: "state" } | { kind: "question"; index: number };

/** Labels are painted into the mode scene; these name the click targets over them. */
const MODES: Array<{ mode: Mode; label: string }> = [
  { mode: "links", label: "Just the links" },
  { mode: "summary", label: "Summary + Links" },
];

export function Questionnaire({ questions }: { questions: Question[] }) {
  const [mode, setMode] = useState<Mode>("summary");
  const [state, setState] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [step, setStep] = useState<Step>({ kind: "mode" });
  const [pending, startTransition] = useTransition();

  const finish = () => {
    const profile: Profile = {
      state,
      answers: questions
        .map((q) => ({ question: q.text, answer: (answers[q.id] ?? []).filter(Boolean).join(", ") }))
        .filter((a) => a.answer),
    };
    startTransition(() => startRun({ profile, mode }));
  };

  if (step.kind === "mode") {
    return (
      <Stage scene="mode" question="What would you like back?">
        {MODES.map((m) => (
          <button
            key={m.mode}
            type="button"
            aria-label={m.label}
            aria-pressed={mode === m.mode}
            onClick={() => setMode(m.mode)}
            className={`hit card card-${m.mode}`}
          >
            {mode === m.mode && <Check />}
          </button>
        ))}
        <button type="button" onClick={() => setStep({ kind: "state" })} className="pill next start">
          Start
        </button>
      </Stage>
    );
  }

  if (step.kind === "state") {
    const next = () => (questions.length ? setStep({ kind: "question", index: 0 }) : finish());
    return (
      <Stage scene="road" question="Which state are you in?">
        <div className="col col-state">
          <div className="field">
            <select className="input" value={state ?? ""} onChange={(e) => setState(e.target.value || null)}>
              <option value="">Not sure / not state specific</option>
              {US_STATES.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.name}
                </option>
              ))}
            </select>
            <p className="help">We&apos;ll favor resources for your state, but national ones are included too.</p>
          </div>
          <div className="nav">
            <button type="button" onClick={() => setStep({ kind: "mode" })} className="pill back">
              Back
            </button>
            <button type="button" onClick={next} className="pill next">
              Next
            </button>
          </div>
        </div>
      </Stage>
    );
  }

  const q = questions[step.index];
  const selected = answers[q.id] ?? [];
  const isLast = step.index === questions.length - 1;
  const next = () => (isLast ? finish() : setStep({ kind: "question", index: step.index + 1 }));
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

  const count = (
    <p className="count">
      Question {step.index + 1} of {questions.length}
    </p>
  );
  const nav = (
    <div className="nav">
      <button type="button" onClick={back} className="pill back">
        Back
      </button>
      <button type="button" onClick={next} className="pill skip">
        Skip
      </button>
      <button
        type="button"
        onClick={next}
        disabled={pending || selected.filter(Boolean).length === 0}
        className="pill next"
      >
        {pending ? "Starting…" : isLast ? "Find resources" : "Next"}
      </button>
    </div>
  );

  // The role scene has four loops painted into it, in the order of the options.
  if (q.display === "interchange" && q.options.length === 4) {
    return (
      <Stage scene="role" question={q.text}>
        {q.options.map((opt, i) => (
          <button
            key={opt}
            type="button"
            aria-label={opt}
            aria-pressed={selected.includes(opt)}
            onClick={() => toggle(opt)}
            className={`hit petal-${i}`}
          >
            {selected.includes(opt) && <Check />}
          </button>
        ))}
        <div className="role-foot">
          {count}
          {nav}
        </div>
      </Stage>
    );
  }

  if (q.display === "signs" && q.options.length <= 4) {
    return (
      <Stage scene="road" question={q.text}>
        <div className="signs-count">
          {count}
          {q.helpText && <p className="help">{q.helpText}</p>}
        </div>
        <div className="strip" />
        <div className="signs">
          {q.options.map((opt, i) => (
            <button
              key={opt}
              type="button"
              aria-pressed={selected.includes(opt)}
              onClick={() => toggle(opt)}
              className="slot"
            >
              <Sign label={opt} number={i + 1} />
              {selected.includes(opt) && <Check />}
            </button>
          ))}
        </div>
        <div className="signs-nav">{nav}</div>
      </Stage>
    );
  }

  return (
    <Stage scene="road" question={q.text}>
      {q.signLabel && (
        <>
          <Image className="road-art" src="/design/road-art.png" alt="" width={1284} height={825} loading="eager" />
          <Sign className="sign-stop" label={q.signLabel} number={q.signNumber} />
        </>
      )}
      <div className="col">
        {count}
        {q.helpText && <p className="help">{q.helpText}</p>}
        {q.options.length ? (
          <div className="tiles">
            {q.options.map((opt) => (
              <button
                key={opt}
                type="button"
                aria-pressed={selected.includes(opt)}
                onClick={() => toggle(opt)}
                className="tile"
              >
                {opt}
              </button>
            ))}
          </div>
        ) : (
          <div className="field">
            <textarea
              className="input"
              rows={3}
              value={selected[0] ?? ""}
              onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: [e.target.value] }))}
              placeholder="Type your answer"
            />
          </div>
        )}
        {nav}
      </div>
    </Stage>
  );
}
