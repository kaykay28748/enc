import { describe, expect, it, vi } from "vitest";
import { WEAK_PINS, generatePin, hashPin, verifyDummyPin, verifyPin } from "./password.js";

describe("PIN generation", () => {
  it("generates five-decimal-digit strings without leading-zero loss", () => {
    const samples = Array.from({ length: 200 }, () => generatePin());
    for (const pin of samples) {
      expect(pin).toMatch(/^\d{5}$/);
    }
    expect(new Set(samples).size).toBeGreaterThan(180);
  });

  it("defines the weak PIN blocklist used by generation", () => {
    expect(WEAK_PINS.has("00000")).toBe(true);
    expect(WEAK_PINS.has("12345")).toBe(true);
    expect(WEAK_PINS.has("54321")).toBe(true);
    expect(WEAK_PINS.has("48291")).toBe(false);
    for (const pin of Array.from({ length: 500 }, () => generatePin())) {
      expect(WEAK_PINS.has(pin)).toBe(false);
    }
  });

  it("never uses Math.random", () => {
    const spy = vi.spyOn(Math, "random");
    generatePin();
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe("PIN hashing", () => {
  it("stores a versioned scrypt encoded hash and verifies in constant time", async () => {
    const { salt, hash } = await hashPin("48291", "pepper-one");
    expect(hash).toMatch(/^scrypt\$32768\$8\$1\$[0-9a-f]+\$[0-9a-f]+$/);
    expect(hash).not.toContain("48291");
    expect(await verifyPin("48291", salt, hash, "pepper-one")).toBe(true);
    expect(await verifyPin("48290", salt, hash, "pepper-one")).toBe(false);
    expect(await verifyPin("48291", salt, hash, "pepper-two")).toBe(false);
    expect(await verifyPin("48291", salt, "invalid-format", "pepper-one")).toBe(false);
    await expect(verifyDummyPin("pepper-one")).resolves.toBe(false);
  });
});
