// `npm run db:migrate` — apply pending migrations (they also run automatically on first connect).
import { closeDb, dbDriver } from "@/lib/db/client";

dbDriver()
  .then(async (d) => {
    console.log(`Database (${d}) is migrated.`);
    await closeDb();
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
