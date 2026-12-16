import "dotenv/config";
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import mysql from "mysql2/promise";

export const integrationSecret = "gramsetu-integration-test-secret-not-for-production-2027";

interface SetupContext {
  provide(name: "authTestDatabaseUrl", value: string): void;
}

export default async function setup({ provide }: SetupContext) {
  const sourceUrl = process.env.DATABASE_URL;
  if (!sourceUrl) throw new Error("DATABASE_URL is required to create the isolated integration database");
  const name = `gramsetu_api_test_${Date.now()}_${randomBytes(4).toString("hex")}`;
  const administratorUrl = new URL(sourceUrl);
  administratorUrl.pathname = "/";
  const testUrl = new URL(sourceUrl);
  testUrl.pathname = `/${name}`;
  const administrator = await mysql.createConnection(administratorUrl.toString());
  await administrator.query(`CREATE DATABASE \`${name}\``);
  await administrator.end();

  const run = (command: string, args: string[]) => {
    const result = spawnSync(command, args, {
      cwd: process.cwd(),
      env: {
        ...process.env,
        DATABASE_URL: testUrl.toString(),
        APP_SECRET: integrationSecret,
        DEMO_MODE: "true",
      },
      stdio: "inherit",
    });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error(`${command} ${args.join(" ")} exited with ${result.status}`);
  };

  const removeDatabase = async () => {
    const connection = await mysql.createConnection(administratorUrl.toString());
    try {
      await connection.query(`DROP DATABASE IF EXISTS \`${name}\``);
    } finally {
      await connection.end();
    }
  };

  try {
    run("npx", ["drizzle-kit", "migrate"]);
    run("npx", ["tsx", "-r", "dotenv/config", "scripts/import-lgd.ts"]);
    run("npx", ["tsx", "-r", "dotenv/config", "db/seed-cli.ts"]);
    provide("authTestDatabaseUrl", testUrl.toString());
  } catch (error) {
    await removeDatabase();
    throw error;
  }
  return removeDatabase;
}

declare module "vitest" {
  interface ProvidedContext {
    authTestDatabaseUrl: string;
  }
}
