import { describe, it, expect } from "vitest";
import { isEqualBytes, parseBetMemo } from "../verifyTransaction";

describe("Transaction Verification", () => {
  describe("isEqualBytes", () => {
    it("returns true for identical buffers", () => {
      const a = Buffer.from([1, 2, 3, 4]);
      const b = Buffer.from([1, 2, 3, 4]);
      expect(isEqualBytes(a, b)).toBe(true);
    });

    it("returns false for different lengths", () => {
      const a = Buffer.from([1, 2, 3]);
      const b = Buffer.from([1, 2, 3, 4]);
      expect(isEqualBytes(a, b)).toBe(false);
    });

    it("returns false for different content", () => {
      const a = Buffer.from([1, 2, 3, 4]);
      const b = Buffer.from([1, 2, 3, 5]);
      expect(isEqualBytes(a, b)).toBe(false);
    });

    it("returns true for empty buffers", () => {
      const a = Buffer.from([]);
      const b = Buffer.from([]);
      expect(isEqualBytes(a, b)).toBe(true);
    });

    it("works with Uint8Array", () => {
      const a = new Uint8Array([1, 2, 3]);
      const b = new Uint8Array([1, 2, 3]);
      expect(isEqualBytes(a, b)).toBe(true);
    });
  });

  describe("parseBetMemo", () => {
    it("parses valid bet memo", () => {
      const result = parseBetMemo("bet:abc123");
      expect(result).toEqual({ type: "bet", id: "abc123" });
    });

    it("parses memo with UUID", () => {
      const result = parseBetMemo("bet:550e8400-e29b-41d4-a716-446655440000");
      expect(result).toEqual({
        type: "bet",
        id: "550e8400-e29b-41d4-a716-446655440000",
      });
    });

    it("handles memo with length prefix", () => {
      const result = parseBetMemo("[32] bet:abc123");
      expect(result).toEqual({ type: "bet", id: "abc123" });
    });

    it("returns null for invalid prefix", () => {
      expect(parseBetMemo("game:abc123")).toBeNull();
    });

    it("returns null for missing ID", () => {
      expect(parseBetMemo("bet:")).toBeNull();
    });

    it("returns null for empty string", () => {
      expect(parseBetMemo("")).toBeNull();
    });

    it("returns null for just bet prefix", () => {
      expect(parseBetMemo("bet")).toBeNull();
    });

    it("trims whitespace from ID", () => {
      const result = parseBetMemo("bet:abc123  ");
      expect(result).toEqual({ type: "bet", id: "abc123" });
    });
  });
});
