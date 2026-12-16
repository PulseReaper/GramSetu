import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import mysql, { type RowDataPacket } from "mysql2/promise";

interface CountRow extends RowDataPacket {
  count: number;
}

const sourceDatabaseUrl = process.env.DATABASE_URL;
if (!sourceDatabaseUrl) throw new Error("DATABASE_URL is required");

const temporaryName = `gramsetu_verify_${Date.now()}_${randomBytes(4).toString("hex")}`;
const administratorUrl = new URL(sourceDatabaseUrl);
administratorUrl.pathname = "/";
const temporaryUrl = new URL(sourceDatabaseUrl);
temporaryUrl.pathname = `/${temporaryName}`;

function run(command: string, args: string[]): void {
  const result = spawnSync(command, args, {
    cwd: process.cwd(),
    env: { ...process.env, DATABASE_URL: temporaryUrl.toString() },
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} ${args.join(" ")} exited with ${result.status}`);
}

async function main(): Promise<void> {
  const administrator = await mysql.createConnection(administratorUrl.toString());
  try {
    await administrator.query(`CREATE DATABASE \`${temporaryName}\``);
    console.log(`Created isolated migration database ${temporaryName}`);
    try {
      run("npx", ["drizzle-kit", "migrate"]);
      run("npx", ["tsx", "-r", "dotenv/config", "scripts/import-lgd.ts"]);
      run("npx", ["tsx", "-r", "dotenv/config", "db/seed-cli.ts"]);

      const verification = await mysql.createConnection(temporaryUrl.toString());
      try {
        const [tableRows] = await verification.query<CountRow[]>(
          "SELECT COUNT(*) AS count FROM information_schema.tables WHERE table_schema = ? AND table_name <> '__drizzle_migrations'",
          [temporaryName],
        );
        const [journalRows] = await verification.query<CountRow[]>(
          "SELECT COUNT(*) AS count FROM __drizzle_migrations",
        );
        const [indexRows] = await verification.query<CountRow[]>(
          "SELECT COUNT(DISTINCT table_name, index_name) AS count FROM information_schema.statistics WHERE table_schema = ? AND index_name <> 'PRIMARY'",
          [temporaryName],
        );
        const [foreignKeyRows] = await verification.query<CountRow[]>(
          "SELECT COUNT(*) AS count FROM information_schema.table_constraints WHERE table_schema = ? AND constraint_type = 'FOREIGN KEY'",
          [temporaryName],
        );
        if (tableRows[0].count !== 43) {
          throw new Error(`Expected 43 application tables in the clean database, found ${tableRows[0].count}`);
        }
        if (journalRows[0].count !== 2) {
          throw new Error(`Expected 2 applied migrations, found ${journalRows[0].count}`);
        }
        if (indexRows[0].count !== 93) {
          throw new Error(`Expected 93 non-primary indexes, found ${indexRows[0].count}`);
        }
        if (foreignKeyRows[0].count !== 41) {
          throw new Error(`Expected 41 foreign keys, found ${foreignKeyRows[0].count}`);
        }
        console.log(
          `Clean migration verified: ${tableRows[0].count} tables, ${indexRows[0].count} non-primary indexes, ${foreignKeyRows[0].count} foreign keys.`,
        );
      } finally {
        await verification.end();
      }
    } finally {
      await administrator.query(`DROP DATABASE \`${temporaryName}\``);
      console.log(`Removed isolated migration database ${temporaryName}`);
    }
  } finally {
    await administrator.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
