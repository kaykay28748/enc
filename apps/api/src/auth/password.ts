import {
  createHmac,
  randomBytes,
  randomInt,
  type ScryptOptions,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCallback) as (
  password: string,
  salt: string,
  keylen: number,
  options?: ScryptOptions,
) => Promise<Buffer>;

const PIN_SCRYPT_N = 32768;
const PIN_SCRYPT_R = 8;
const PIN_SCRYPT_P = 1;
const PIN_SCRYPT_KEYLEN = 32;
const PIN_SCRYPT_MAXMEM = 64 * 1024 * 1024;
const DEV_PIN_PEPPER = "local-development-pin-pepper-not-for-production";

export const WEAK_PINS = new Set([
  "00000",
  "11111",
  "22222",
  "33333",
  "44444",
  "55555",
  "66666",
  "77777",
  "88888",
  "99999",
  "01234",
  "12345",
  "23456",
  "34567",
  "45678",
  "56789",
  "54321",
  "65432",
  "76543",
  "87654",
  "98765",
]);

export async function hashPassword(password: string, salt = randomBytes(16).toString("hex")) {
  const hash = await scrypt(password, salt, 64);
  return { salt, hash: hash.toString("hex") };
}

export async function verifyPassword(password: string, salt: string, expectedHash: string) {
  const { hash } = await hashPassword(password, salt);
  const actual = Buffer.from(hash, "hex");
  const expected = Buffer.from(expectedHash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function createTemporaryPassword() {
  return `${randomBytes(18).toString("base64url")}aA7!`;
}

export function generatePin() {
  for (let attempt = 0; attempt < 64; attempt += 1) {
    const pin = String(randomInt(0, 100000)).padStart(5, "0");
    if (!WEAK_PINS.has(pin)) {
      return pin;
    }
  }
  return String(randomInt(0, 100000)).padStart(5, "0");
}

export async function hashPin(
  pin: string,
  pepper?: string,
  salt = randomBytes(16).toString("hex"),
) {
  const effectivePepper = resolvePinPepper(pepper);
  const peppered = createHmac("sha256", effectivePepper).update(pin).digest("hex");
  const derived = await scrypt(peppered, salt, PIN_SCRYPT_KEYLEN, {
    N: PIN_SCRYPT_N,
    r: PIN_SCRYPT_R,
    p: PIN_SCRYPT_P,
    maxmem: PIN_SCRYPT_MAXMEM,
  });
  return {
    salt,
    hash: `scrypt$${PIN_SCRYPT_N}$${PIN_SCRYPT_R}$${PIN_SCRYPT_P}$${salt}$${derived.toString("hex")}`,
  };
}

export async function verifyPin(
  pin: string,
  salt: string,
  encodedHash: string,
  pepper?: string,
): Promise<boolean> {
  const parts = encodedHash.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") {
    return false;
  }
  const n = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  if (!Number.isSafeInteger(n) || !Number.isSafeInteger(r) || !Number.isSafeInteger(p)) {
    return false;
  }

  const effectivePepper = resolvePinPepper(pepper);
  const peppered = createHmac("sha256", effectivePepper).update(pin).digest("hex");
  const derived = await scrypt(peppered, salt, PIN_SCRYPT_KEYLEN, {
    N: n,
    r,
    p,
    maxmem: PIN_SCRYPT_MAXMEM,
  });
  const expected = Buffer.from(parts[5], "hex");
  return derived.length === expected.length && timingSafeEqual(derived, expected);
}

export async function verifyDummyPin(pepper?: string) {
  const { salt, hash } = await hashPin("00000", pepper);
  return verifyPin("99999", salt, hash, pepper);
}

function resolvePinPepper(pepper?: string) {
  return pepper && pepper.length > 0 ? pepper : DEV_PIN_PEPPER;
}
