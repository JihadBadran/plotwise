/**
 * Seed sensors and sample readings. Deterministic: fixed site list, fixed end
 * time and a seeded PRNG, so every checkout gets identical data.
 */
import { closePool, getPool } from "../src/lib/db";

// [code, name, model, status, installed_on, lon, lat]
const SITES: [string, string, string, string, string, number, number][] = [
  ["LDS-001", "Leeds Headrow", "AQ-350", "active", "2022-03-14", -1.5478, 53.7997],
  ["LDS-002", "Kirkstall Road", "AQ-200", "active", "2022-05-02", -1.5869, 53.8081],
  ["LDS-003", "Headingley Lane", "AQ-200", "active", "2022-06-20", -1.5761, 53.8194],
  ["LDS-004", "Leeds Dock", "AQ-200", "active", "2023-01-11", -1.5327, 53.7913],
  ["LDS-005", "Armley Gyratory", "AQ-350", "active", "2022-09-05", -1.5713, 53.7949],
  ["LDS-006", "Roundhay Park", "AQ-200", "active", "2023-04-18", -1.4985, 53.8382],
  ["LDS-007", "Hunslet Road", "AQ-350", "maintenance", "2022-11-23", -1.5361, 53.7831],
  ["LDS-008", "Chapeltown Road", "AQ-200", "active", "2023-02-27", -1.5329, 53.8163],
  ["LDS-009", "Cross Gates", "AQ-200", "active", "2023-07-06", -1.4513, 53.8057],
  ["LDS-010", "Morley Town Hall", "AQ-200", "active", "2023-08-15", -1.5986, 53.7441],
  ["LDS-011", "Pudsey Centre", "AQ-200", "active", "2023-09-01", -1.6612, 53.7957],
  ["LDS-012", "Horsforth Ring Road", "AQ-350", "active", "2023-10-12", -1.6379, 53.8414],
  ["BFD-001", "Bradford Interchange", "AQ-350", "active", "2022-04-04", -1.7497, 53.7911],
  ["BFD-002", "Manningham Lane", "AQ-200", "active", "2022-07-19", -1.7612, 53.8039],
  ["BFD-003", "Shipley Market Square", "AQ-200", "active", "2023-03-08", -1.7763, 53.8334],
  ["BFD-004", "Canal Road", "AQ-350", "active", "2023-05-22", -1.7521, 53.8102],
  ["BFD-005", "Great Horton Road", "AQ-200", "offline", "2022-12-01", -1.7801, 53.7822],
  ["BFD-006", "Keighley North Street", "AQ-200", "active", "2023-11-07", -1.9064, 53.8678],
  ["BFD-007", "Bingley Main Street", "AQ-200", "active", "2024-01-16", -1.8381, 53.8486],
  ["WKF-001", "Wakefield Kirkgate", "AQ-350", "active", "2022-08-09", -1.4921, 53.6797],
  ["WKF-002", "Ings Road", "AQ-200", "active", "2023-06-13", -1.5031, 53.6789],
  ["WKF-003", "Castleford Centre", "AQ-200", "active", "2023-12-04", -1.3556, 53.7258],
  ["WKF-004", "Pontefract Market Place", "AQ-200", "active", "2024-02-20", -1.3121, 53.6913],
  ["HFX-001", "Halifax Broad Street", "AQ-350", "active", "2022-10-17", -1.8603, 53.7246],
  ["HFX-002", "Sowerby Bridge", "AQ-200", "active", "2023-08-29", -1.9087, 53.7081],
  ["HFX-003", "Brighouse Centre", "AQ-200", "active", "2024-03-05", -1.7806, 53.7003],
  ["HUD-001", "Huddersfield Ring Road", "AQ-350", "active", "2022-06-06", -1.7851, 53.6459],
  ["HUD-002", "Lockwood Road", "AQ-200", "active", "2023-05-09", -1.7968, 53.6351],
  ["HUD-003", "Dewsbury Bus Station", "AQ-200", "active", "2023-09-26", -1.6312, 53.6902],
  ["HUD-004", "Batley Commercial Street", "AQ-200", "maintenance", "2024-04-11", -1.6349, 53.7161],
];

const END = Date.parse("2025-01-15T12:00:00Z");
const HOURS = 48;

function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function main() {
  const client = await getPool().connect();
  const random = mulberry32(42);
  try {
    await client.query("BEGIN");
    await client.query("TRUNCATE readings, sensors RESTART IDENTITY");
    for (const [code, name, model, status, installedOn, lon, lat] of SITES) {
      const inserted = await client.query<{ id: number }>(
        `INSERT INTO sensors (code, name, model, status, installed_on, geom)
         VALUES ($1, $2, $3, $4, $5, ST_SetSRID(ST_MakePoint($6, $7), 4326)) RETURNING id`,
        [code, name, model, status, installedOn, lon, lat],
      );
      if (status === "offline") continue; // offline sensors have no recent data
      const sensorId = inserted.rows[0]!.id;
      const base = 6 + random() * 30; // site-level PM2.5 baseline, µg/m³
      const times: string[] = [];
      const pm25: number[] = [];
      const pm10: number[] = [];
      const no2: number[] = [];
      for (let h = HOURS - 1; h >= 0; h--) {
        const t = new Date(END - h * 3_600_000);
        const hour = t.getUTCHours();
        const rush = hour >= 7 && hour <= 9 ? 1.5 : hour >= 16 && hour <= 18 ? 1.35 : 1;
        const p25 = Math.max(1, base * rush * (0.8 + random() * 0.4));
        times.push(t.toISOString());
        pm25.push(Number(p25.toFixed(1)));
        pm10.push(Number((p25 * (1.4 + random() * 0.5)).toFixed(1)));
        no2.push(Number((p25 * (1.1 + random() * 1.2)).toFixed(1)));
      }
      await client.query(
        `INSERT INTO readings (sensor_id, recorded_at, pm25, pm10, no2)
         SELECT $1, * FROM unnest($2::timestamptz[], $3::numeric[], $4::numeric[], $5::numeric[])`,
        [sensorId, times, pm25, pm10, no2],
      );
    }
    await client.query("COMMIT");
    console.log(`seeded ${SITES.length} sensors with ${HOURS} hourly readings each`);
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
