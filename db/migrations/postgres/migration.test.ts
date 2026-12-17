import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";

async function migrate() {
  const database = new PGlite();
  for (const filename of ["0001_initial.sql", "0002_step2_auth.sql", "0003_event_idempotency.sql"]) {
    const migration = await readFile(fileURLToPath(new URL(`./${filename}`, import.meta.url)), "utf8");
    await database.exec(migration);
  }
  return database;
}

describe("PostgreSQL compatibility migration", () => {
  it("executes and creates the complete schema", async () => {
    const database = await migrate();
    try {
      const tables = await database.query<{ count: string }>(
        "SELECT COUNT(*)::text AS count FROM information_schema.tables WHERE table_schema = 'public'",
      );
      const enums = await database.query<{ count: string }>(
        "SELECT COUNT(*)::text AS count FROM pg_type WHERE typtype = 'e'",
      );
      const foreignKeys = await database.query<{ count: string }>(
        "SELECT COUNT(*)::text AS count FROM information_schema.table_constraints WHERE table_schema = 'public' AND constraint_type = 'FOREIGN KEY'",
      );
      const uniqueKeys = await database.query<{ count: string }>(
        "SELECT COUNT(*)::text AS count FROM information_schema.table_constraints WHERE table_schema = 'public' AND constraint_type = 'UNIQUE'",
      );
      const triggers = await database.query<{ count: string }>(
        "SELECT COUNT(*)::text AS count FROM information_schema.triggers WHERE trigger_schema = 'public'",
      );
      const memberIndex = await database.query<{ count: string }>(
        "SELECT COUNT(*)::text AS count FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'vulnerability_member_idx'",
      );

      expect(Number(tables.rows[0].count)).toBe(43);
      expect(Number(enums.rows[0].count)).toBe(30);
      expect(Number(foreignKeys.rows[0].count)).toBe(41);
      expect(Number(uniqueKeys.rows[0].count)).toBe(30);
      expect(Number(triggers.rows[0].count)).toBe(25);
      expect(Number(memberIndex.rows[0].count)).toBe(1);
    } finally {
      await database.close();
    }
  }, 30_000);

  it("enforces non-null rollup identity and updated-at triggers", async () => {
    const database = await migrate();
    try {
      await database.query(
        "INSERT INTO dashboard_rollups (id, location_level, location_code, window_days, metrics_json) VALUES ('r-1', 'state', '21', 30, '{}'::jsonb)",
      );
      await expect(
        database.query(
          "INSERT INTO dashboard_rollups (id, location_level, location_code, window_days, metrics_json) VALUES ('r-2', 'state', '21', 30, '{}'::jsonb)",
        ),
      ).rejects.toThrow();
      await expect(
        database.query(
          "INSERT INTO dashboard_rollups (id, location_level, location_code, window_days, metrics_json) VALUES ('r-3', 'state', NULL, 30, '{}'::jsonb)",
        ),
      ).rejects.toThrow();

      await database.query(
        "INSERT INTO locations (id, code, name_en, level, source_version, updated_at) VALUES ('loc-1', '21', 'Odisha', 'state', 'test', '2020-01-01T00:00:00Z')",
      );
      await database.query("UPDATE locations SET name_en = 'Odisha updated' WHERE id = 'loc-1'");
      const updated = await database.query<{ updated_at: Date }>(
        "SELECT updated_at FROM locations WHERE id = 'loc-1'",
      );
      expect(updated.rows[0].updated_at.getUTCFullYear()).toBeGreaterThan(2020);
    } finally {
      await database.close();
    }
  }, 30_000);
});
