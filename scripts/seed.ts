/** Load all sample data in one transaction. Safe to run repeatedly. */
import { closePool, getPool } from "../src/lib/db";
import { seedPlanner } from "./seed/planner";
import { seedSensors } from "./seed/sensors";
import { seedStations } from "./seed/stations";

async function main() {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    for (const seed of [seedStations, seedPlanner, seedSensors]) console.log(`seeded ${await seed(client)}`);
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(closePool);
