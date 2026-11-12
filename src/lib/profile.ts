import { z } from "zod";

export const modeSchema = z.enum(["links", "summary"]);
export type Mode = z.infer<typeof modeSchema>;

/**
 * Built from the questionnaire. State comes from a built-in question and is
 * the only answer treated specially (resources are tagged by state). The
 * CMS questions' answers are free text that goes straight into the search
 * query and the agent prompt.
 */
export const profileSchema = z.object({
  state: z.string().nullable().default(null),
  answers: z.array(z.object({ question: z.string(), answer: z.string() })).default([]),
});

export type Profile = z.infer<typeof profileSchema>;

/** Plain rendering of the profile for the agent prompt and the embedding query. */
export function describeProfile(profile: Profile): string {
  const lines = profile.answers.map((a) => `${a.question} ${a.answer}`);
  if (profile.state) lines.unshift(`State: ${profile.state}`);
  return lines.length ? lines.join("\n") : "No profile information provided.";
}
