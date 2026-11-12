import { sql } from "./db";
import type { AgentUIMessage, Mode } from "./agent";
import type { Profile } from "./profile";

export type Run = {
  id: string;
  profile: Profile;
  mode: Mode;
  answer: AgentUIMessage | null;
};

export async function createRun(profile: Profile, mode: Mode): Promise<string> {
  const id = crypto.randomUUID();
  await sql`insert into runs (id, profile, mode) values (${id}, ${sql.json(profile)}, ${mode})`;
  return id;
}

export async function getRun(id: string): Promise<Run | null> {
  const [row] = await sql<Run[]>`select id, profile, mode, answer from runs where id = ${id}`;
  return row ?? null;
}

export async function saveAnswer(id: string, answer: AgentUIMessage) {
  await sql`update runs set answer = ${sql.json(answer)} where id = ${id}`;
}
