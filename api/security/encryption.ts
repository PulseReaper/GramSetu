import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";

const VERSION = "v1";
const IV_BYTES = 12;
const TAG_BYTES = 16;

function encryptionKey(secret: string): Buffer {
  if (secret.length < 32) {
    throw new Error("The field-encryption secret must contain at least 32 characters");
  }
  return createHash("sha256").update(secret, "utf8").digest();
}

export function encryptSensitive(value: string, secret: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(secret), iv);
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv, tag, ciphertext]
    .map((part, index) => (index === 0 ? String(part) : (part as Buffer).toString("base64url")))
    .join(".");
}

export function decryptSensitive(envelope: string, secret: string): string {
  try {
    const [version, ivEncoded, tagEncoded, ciphertextEncoded, extra] = envelope.split(".");
    if (version !== VERSION || !ivEncoded || !tagEncoded || !ciphertextEncoded || extra) {
      throw new Error("Invalid envelope");
    }
    const iv = Buffer.from(ivEncoded, "base64url");
    const tag = Buffer.from(tagEncoded, "base64url");
    const ciphertext = Buffer.from(ciphertextEncoded, "base64url");
    if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES || ciphertext.length === 0) {
      throw new Error("Invalid envelope");
    }
    const decipher = createDecipheriv("aes-256-gcm", encryptionKey(secret), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  } catch {
    throw new Error("Unable to decrypt sensitive value");
  }
}
