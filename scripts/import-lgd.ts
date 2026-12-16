import "dotenv/config";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { DuckDBConnection, DuckDBInstance } from "@duckdb/node-api";
import { count, eq, sql } from "drizzle-orm";
import { getDb } from "../api/queries/connection";
import { locationId, type LocationLevel } from "../db/location-id";
import { locations } from "../db/schema";

const SOURCE_VERSION = "lgd-parquet:2026-12-08";
const RELEASE = "https://github.com/ramSeraph/opendata/releases/download/lgd-parquet-latest";
const SOURCE_FILES = {
  districts: "districts.2026-12-08.1af15ee053a35951.parquet",
  blocks: "blocks.2026-12-08.accebba3602e1ebe.parquet",
  villages: "villages.2026-12-08.a62d47fb91c1b287.parquet",
  gpMapping: "gp_mapping.2026-12-08.312879887145eb80.parquet",
  villagesByBlocks: "villages_by_blocks.2026-12-08.57961073a66a3e86.parquet",
  priLocalBodies: "pri_local_bodies.2026-12-08.d68dfeca82c262d8.parquet",
} as const;

type SourceName = keyof typeof SOURCE_FILES;
type Row = Record<string, unknown>;
type NewLocation = typeof locations.$inferInsert;

const cacheDir = process.env.LGD_CACHE_DIR ?? "/tmp/gramsetu-lgd";
const odiaPattern = /[\u0b00-\u0b7f]/u;
const text = (value: unknown): string => String(value ?? "").trim();
const code = (value: unknown): string => text(value);
const optionalCode = (value: unknown): string | null => {
  const normalized = code(value);
  return normalized === "" || normalized === "0" ? null : normalized;
};
const odiaName = (value: unknown): string | null => {
  const name = text(value);
  return odiaPattern.test(name) ? name : null;
};

async function downloadSources(): Promise<Record<SourceName, string>> {
  await mkdir(cacheDir, { recursive: true });
  const entries = await Promise.all(
    Object.entries(SOURCE_FILES).map(async ([name, filename]) => {
      const destination = path.join(cacheDir, `${name}.parquet`);
      if (process.env.LGD_FORCE_DOWNLOAD === "true") {
        await writeFile(destination, "");
      }
      try {
        await readFile(destination, { flag: "r" });
      } catch {
        const response = await fetch(`${RELEASE}/${filename}`);
        if (!response.ok) throw new Error(`LGD download failed for ${name}: HTTP ${response.status}`);
        await writeFile(destination, Buffer.from(await response.arrayBuffer()));
      }
      return [name, destination] as const;
    }),
  );
  return Object.fromEntries(entries) as Record<SourceName, string>;
}

async function readOdishaRows(connection: DuckDBConnection, file: string): Promise<Row[]> {
  const escaped = file.replaceAll("'", "''");
  const result = await connection.runAndReadAll(`SELECT * FROM read_parquet('${escaped}') WHERE state_code = 21`);
  return result.getRowObjects() as Row[];
}

function baseLocation(level: LocationLevel, locationCode: string, nameEn: string): Pick<NewLocation, "id" | "code" | "nameEn" | "level" | "sourceVersion" | "stateCode"> {
  return {
    id: locationId(level, locationCode),
    code: locationCode,
    nameEn,
    level,
    sourceVersion: SOURCE_VERSION,
    stateCode: "21",
  };
}

async function upsertLocations(rows: NewLocation[]): Promise<void> {
  const db = getDb();
  for (let start = 0; start < rows.length; start += 400) {
    const batch = rows.slice(start, start + 400);
    await db.insert(locations).values(batch).onDuplicateKeyUpdate({
      set: {
        nameEn: sql`values(name_en)`,
        nameOr: sql`values(name_or)`,
        parentCode: sql`values(parent_code)`,
        transliterationReviewed: sql`values(transliteration_reviewed)`,
        hierarchyReviewed: sql`values(hierarchy_reviewed)`,
        sourceNote: sql`values(source_note)`,
        sourceVersion: sql`values(source_version)`,
        districtCode: sql`values(district_code)`,
        blockCode: sql`values(block_code)`,
        gpCode: sql`values(gp_code)`,
        villageCode: sql`values(village_code)`,
        updatedAt: new Date(),
      },
    });
  }
}

function note(parts: Array<string | undefined>): string | null {
  const present = parts.filter((part): part is string => Boolean(part));
  return present.length > 0 ? present.join(" ") : null;
}

async function main(): Promise<void> {
  const files = await downloadSources();
  const instance = await DuckDBInstance.create(":memory:");
  const connection = await instance.connect();

  try {
    const [districtRows, blockRows, villageRows, gpMappingRows, villageBlockRows, priRows] = await Promise.all([
      readOdishaRows(connection, files.districts),
      readOdishaRows(connection, files.blocks),
      readOdishaRows(connection, files.villages),
      readOdishaRows(connection, files.gpMapping),
      readOdishaRows(connection, files.villagesByBlocks),
      readOdishaRows(connection, files.priLocalBodies),
    ]);

    if (districtRows.length !== 30) throw new Error(`Expected 30 districts, received ${districtRows.length}`);
    if (blockRows.length !== 314) throw new Error(`Expected 314 blocks, received ${blockRows.length}`);
    if (villageRows.length !== 51_800) throw new Error(`Expected 51,800 villages, received ${villageRows.length}`);

    const officialGps = priRows.filter((row) => text(row.local_body_type_name) === "Gram Panchayat");
    if (officialGps.length !== 6_733) throw new Error(`Expected 6,733 GPs, received ${officialGps.length}`);

    const state: NewLocation = {
      ...baseLocation("state", "21", "Odisha"),
      nameOr: "ଓଡ଼ିଶା",
      parentCode: null,
      transliterationReviewed: true,
      hierarchyReviewed: true,
      sourceNote: null,
      districtCode: null,
      blockCode: null,
      gpCode: null,
      villageCode: null,
    };

    const districts: NewLocation[] = districtRows.map((row) => {
      const districtCode = code(row.district_code);
      return {
        ...baseLocation("district", districtCode, text(row.district_name)),
        nameOr: null,
        parentCode: "21",
        transliterationReviewed: false,
        hierarchyReviewed: true,
        sourceNote: "Odia district name is not supplied by this LGD extract.",
        districtCode,
        blockCode: null,
        gpCode: null,
        villageCode: null,
      };
    });

    const blocks: NewLocation[] = blockRows.map((row) => {
      const blockCode = code(row.block_code);
      const districtCode = code(row.district_code);
      return {
        ...baseLocation("block", blockCode, text(row.block_name)),
        nameOr: odiaName(row.block_name_local),
        parentCode: districtCode,
        transliterationReviewed: odiaName(row.block_name_local) !== null,
        hierarchyReviewed: true,
        sourceNote: odiaName(row.block_name_local) ? null : "Odia block name is not supplied by this LGD extract.",
        districtCode,
        blockCode,
        gpCode: null,
        villageCode: null,
      };
    });

    const gpDistricts = new Map<string, Set<string>>();
    const villageGpMappings = new Map<string, Set<string>>();
    for (const row of gpMappingRows) {
      const gpCode = optionalCode(row.local_body_code);
      if (!gpCode) continue;
      const districtCode = code(row.district_code);
      if (!gpDistricts.has(gpCode)) gpDistricts.set(gpCode, new Set());
      gpDistricts.get(gpCode)!.add(districtCode);
      const villageCode = code(row.village_code);
      if (!villageGpMappings.has(villageCode)) villageGpMappings.set(villageCode, new Set());
      villageGpMappings.get(villageCode)!.add(gpCode);
    }

    const gpBlockVotes = new Map<string, Map<string, number>>();
    const villageBlockMappings = new Map<string, Array<{ gp: string | null; block: string }>>();
    for (const row of villageBlockRows) {
      const gpCode = optionalCode(row.local_body_code);
      const blockCode = code(row.block_code);
      if (gpCode) {
        if (!gpBlockVotes.has(gpCode)) gpBlockVotes.set(gpCode, new Map());
        const votes = gpBlockVotes.get(gpCode)!;
        votes.set(blockCode, (votes.get(blockCode) ?? 0) + 1);
      }
      const villageCode = code(row.village_code);
      if (!villageBlockMappings.has(villageCode)) villageBlockMappings.set(villageCode, []);
      villageBlockMappings.get(villageCode)!.push({ gp: gpCode, block: blockCode });
    }

    const gpBlockChoice = new Map<string, { block: string; multiple: boolean }>();
    for (const [gpCode, votes] of gpBlockVotes) {
      const ranked = [...votes.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
      gpBlockChoice.set(gpCode, { block: ranked[0][0], multiple: ranked.length > 1 });
    }

    const gps: NewLocation[] = officialGps.map((row) => {
      const gpCode = code(row.local_body_code);
      const districtOptions = [...(gpDistricts.get(gpCode) ?? [])].sort();
      const districtCode = districtOptions[0] ?? null;
      const blockChoice = gpBlockChoice.get(gpCode);
      const reviewNeeded = !districtCode || !blockChoice || districtOptions.length > 1 || blockChoice.multiple;
      return {
        ...baseLocation("gp", gpCode, text(row.local_body_name)),
        nameOr: odiaName(row.local_body_name_local),
        parentCode: blockChoice?.block ?? districtCode,
        transliterationReviewed: odiaName(row.local_body_name_local) !== null,
        hierarchyReviewed: !reviewNeeded,
        sourceNote: note([
          !districtCode ? "District mapping is unavailable in the source." : undefined,
          districtOptions.length > 1 ? "Multiple district mappings exist; the first LGD code is retained for review." : undefined,
          !blockChoice ? "No reliable block mapping exists; this GP is attached to its district for review." : undefined,
          blockChoice?.multiple ? "The GP spans multiple blocks; the block with the most village mappings is primary." : undefined,
          !odiaName(row.local_body_name_local) ? "Odia GP name requires review." : undefined,
        ]),
        districtCode,
        blockCode: blockChoice?.block ?? null,
        gpCode,
        villageCode: null,
      };
    });

    const villages: NewLocation[] = villageRows.map((row) => {
      const villageCode = code(row.village_code);
      const districtCode = code(row.district_code);
      const mappedGps = villageGpMappings.get(villageCode) ?? new Set<string>();
      const directMappings = villageBlockMappings.get(villageCode) ?? [];
      const chosenDirect = directMappings.find((mapping) => mapping.gp !== null && mappedGps.has(mapping.gp)) ?? directMappings[0];
      const gpCode = chosenDirect?.gp ?? [...mappedGps].sort()[0] ?? null;
      const blockCode = chosenDirect?.block ?? (gpCode ? gpBlockChoice.get(gpCode)?.block : undefined) ?? null;
      const uniqueDirectGps = new Set(directMappings.map((mapping) => mapping.gp));
      const reviewNeeded = !gpCode || !blockCode || mappedGps.size !== 1 || uniqueDirectGps.size > 1;
      return {
        ...baseLocation("village", villageCode, text(row.village_name)),
        nameOr: odiaName(row.village_name_local),
        parentCode: gpCode,
        transliterationReviewed: odiaName(row.village_name_local) !== null,
        hierarchyReviewed: !reviewNeeded,
        sourceNote: note([
          !gpCode ? "GP mapping is unavailable in the source." : undefined,
          mappedGps.size > 1 ? "Multiple GP mappings exist; the block mapping is used to select one." : undefined,
          uniqueDirectGps.size > 1 ? "Duplicate village-to-GP block mappings exist; the GP export mapping is preferred." : undefined,
          !blockCode ? "Block mapping requires review." : undefined,
          !odiaName(row.village_name_local) ? "Odia village name requires review." : undefined,
        ]),
        districtCode,
        blockCode,
        gpCode,
        villageCode,
      };
    });

    for (const [level, rows] of [["state", [state]], ["district", districts], ["block", blocks], ["gp", gps], ["village", villages]] as const) {
      await upsertLocations([...rows]);
      console.log(`Imported ${rows.length} ${level} records.`);
    }

    const db = getDb();
    for (const level of ["state", "district", "block", "gp", "village"] as const) {
      const [result] = await db.select({ total: count() }).from(locations).where(eq(locations.level, level));
      console.log(`Database read-back: ${level}=${result.total}`);
    }
    console.log("LGD import complete. Source: Ministry of Panchayati Raj LGD via ramSeraph/opendata, GODL-India.");
  } finally {
    connection.closeSync();
  }
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
