import { describe, it, expect, vi, beforeEach } from "vitest";
import { extractApiKey } from "../auth";

beforeEach(() => {
  vi.clearAllMocks();
});

// Helper to create a minimal NextRequest-like object
function mockRequest(authHeader?: string) {
  return {
    headers: {
      get: (name: string) => {
        if (name === "authorization") return authHeader ?? null;
        return null;
      },
    },
  } as unknown as import("next/server").NextRequest;
}

describe("Auth", () => {
  describe("extractApiKey", () => {
    it("extracts API key from valid Bearer token", () => {
      const req = mockRequest("Bearer ak_test123");
      expect(extractApiKey(req)).toBe("ak_test123");
    });

    it("returns null when no Authorization header", () => {
      const req = mockRequest();
      expect(extractApiKey(req)).toBeNull();
    });

    it("returns null for empty Authorization header", () => {
      const req = mockRequest("");
      expect(extractApiKey(req)).toBeNull();
    });

    it("returns null for non-Bearer scheme", () => {
      const req = mockRequest("Basic dXNlcjpwYXNz");
      expect(extractApiKey(req)).toBeNull();
    });

    it("returns null for Bearer with no token", () => {
      const req = mockRequest("Bearer");
      expect(extractApiKey(req)).toBeNull();
    });

    it("returns null for Bearer with extra parts", () => {
      const req = mockRequest("Bearer token extra");
      expect(extractApiKey(req)).toBeNull();
    });

    it("handles API key with special characters", () => {
      const req = mockRequest("Bearer ak_abc-123_XYZ");
      expect(extractApiKey(req)).toBe("ak_abc-123_XYZ");
    });
  });
});
