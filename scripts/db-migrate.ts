/** Applies db/schema.sql. Run with: pnpm db:migrate */
import "./load-env";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import postgres from "postgres";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Missing DATABASE_URL in .env.local");
  const sql = postgres(url, { prepare: false, max: 1, onnotice: () => {} });
  const schema = readFileSync(resolve(process.cwd(), "db/schema.sql"), "utf8");
  await sql.unsafe(schema);
  await sql.end();
  console.log("schema applied");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
