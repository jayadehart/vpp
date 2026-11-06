/**
 * Full sync from Contentful into Postgres. Run with:
 *   pnpm reindex          # index anything not yet indexed
 *   pnpm reindex --force  # reindex everything
 */
import "./load-env";
import { syncAll } from "../src/lib/indexer";
import { sql } from "../src/lib/db";

async function main() {
  const force = process.argv.includes("--force");
  const result = await syncAll({ force });
  console.log(result);
  await sql.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
