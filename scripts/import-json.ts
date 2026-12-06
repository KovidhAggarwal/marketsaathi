// `npm run db:import [path/to/db.json]` — one-time import of the old JSON database into Postgres.
import { closeDb } from "@/lib/db/client";
import { importLegacyJson, legacyJsonPath } from "@/lib/db/import-json";

importLegacyJson(process.argv[2] ?? legacyJsonPath())
  .then(async (r) => {
    console.log(`Imported ${r.users} business(es) (${r.skippedUsers} already there), ${r.autopilot} autopilot state(s), ${r.playbooks} playbook(s) from ${r.file}.`);
    await closeDb();
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
