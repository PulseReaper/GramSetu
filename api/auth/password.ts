import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const KEY_LENGTH = 64;
const SCRYPT = { N: 16_384, r: 8, p: 1 } as const;

export function hashPassword(password: string): string {
  if (password.length < 10 || password.length > 128) {
    throw new Error("Passwords must contain between 10 and 128 characters");
  }
  const salt = randomBytes(16);
  const derived = scryptSync(password, salt, KEY_LENGTH, SCRYPT);
  return ["scrypt", SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString("base64url"), derived.toString("base64url")].join("$");
}

export function verifyPassword(password: string, encoded: string | null): boolean {
  if (!encoded) return false;
  try {
    const [algorithm, n, r, p, saltEncoded, hashEncoded, extra] = encoded.split("$");
    if (algorithm !== "scrypt" || extra || !n || !r || !p || !saltEncoded || !hashEncoded) return false;
    const options = { N: Number(n), r: Number(r), p: Number(p) };
    if (options.N !== SCRYPT.N || options.r !== SCRYPT.r || options.p !== SCRYPT.p) return false;
    const expected = Buffer.from(hashEncoded, "base64url");
    const actual = scryptSync(password, Buffer.from(saltEncoded, "base64url"), expected.length, options);
    return expected.length === KEY_LENGTH && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}
