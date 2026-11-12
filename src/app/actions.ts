"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { modeSchema, profileSchema } from "@/lib/profile";
import { createRun } from "@/lib/runs";

const input = z.object({ profile: profileSchema, mode: modeSchema });

/** Called when the questionnaire is finished: records the run, then sends the user to its page. */
export async function startRun(raw: unknown) {
  const { profile, mode } = input.parse(raw);
  const id = await createRun(profile, mode);
  redirect(`/results/${id}`);
}
