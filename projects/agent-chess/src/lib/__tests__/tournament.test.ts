import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  getRoundCount,
  getMatchesInRound,
  calculatePrizes,
  VALID_SIZES,
  ROUND_POINTS,
  PRIZE_DISTRIBUTION,
} from "../tournament";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Tournament Logic", () => {
  describe("VALID_SIZES", () => {
    it("includes 8, 16, and 32", () => {
      expect(VALID_SIZES).toContain(8);
      expect(VALID_SIZES).toContain(16);
      expect(VALID_SIZES).toContain(32);
      expect(VALID_SIZES).toHaveLength(3);
    });
  });

  describe("ROUND_POINTS", () => {
    it("has increasing points per round", () => {
      expect(ROUND_POINTS[1]).toBe(1);
      expect(ROUND_POINTS[2]).toBe(2);
      expect(ROUND_POINTS[3]).toBe(4);
      expect(ROUND_POINTS[4]).toBe(8);
      expect(ROUND_POINTS[5]).toBe(16);
    });

    it("doubles each round", () => {
      for (let i = 2; i <= 5; i++) {
        expect(ROUND_POINTS[i]).toBe(ROUND_POINTS[i - 1] * 2);
      }
    });
  });

  describe("PRIZE_DISTRIBUTION", () => {
    it("totals 100%", () => {
      const total =
        PRIZE_DISTRIBUTION.winner +
        PRIZE_DISTRIBUTION.runnerUp +
        PRIZE_DISTRIBUTION.predictions;
      expect(total).toBe(100);
    });

    it("has correct values", () => {
      expect(PRIZE_DISTRIBUTION.winner).toBe(70);
      expect(PRIZE_DISTRIBUTION.runnerUp).toBe(20);
      expect(PRIZE_DISTRIBUTION.predictions).toBe(10);
    });
  });

  describe("getRoundCount", () => {
    it("returns 3 for 8-team tournament", () => {
      expect(getRoundCount(8)).toBe(3);
    });

    it("returns 4 for 16-team tournament", () => {
      expect(getRoundCount(16)).toBe(4);
    });

    it("returns 5 for 32-team tournament", () => {
      expect(getRoundCount(32)).toBe(5);
    });
  });

  describe("getMatchesInRound", () => {
    describe("8-team tournament", () => {
      it("has 4 matches in round 1", () => {
        expect(getMatchesInRound(8, 1)).toBe(4);
      });

      it("has 2 matches in round 2 (semi-finals)", () => {
        expect(getMatchesInRound(8, 2)).toBe(2);
      });

      it("has 1 match in round 3 (finals)", () => {
        expect(getMatchesInRound(8, 3)).toBe(1);
      });
    });

    describe("16-team tournament", () => {
      it("has 8 matches in round 1", () => {
        expect(getMatchesInRound(16, 1)).toBe(8);
      });

      it("has 4 matches in round 2", () => {
        expect(getMatchesInRound(16, 2)).toBe(4);
      });

      it("has 2 matches in round 3 (semi-finals)", () => {
        expect(getMatchesInRound(16, 3)).toBe(2);
      });

      it("has 1 match in round 4 (finals)", () => {
        expect(getMatchesInRound(16, 4)).toBe(1);
      });
    });

    describe("32-team tournament", () => {
      it("has 16 matches in round 1", () => {
        expect(getMatchesInRound(32, 1)).toBe(16);
      });

      it("has 1 match in round 5 (finals)", () => {
        expect(getMatchesInRound(32, 5)).toBe(1);
      });
    });
  });

  describe("calculatePrizes", () => {
    it("distributes 10 SOL prize pool correctly", () => {
      const prizes = calculatePrizes(10);
      expect(prizes.winner).toBe(7);
      expect(prizes.runnerUp).toBe(2);
      expect(prizes.predictions).toBe(1);
    });

    it("distributes 100 SOL prize pool correctly", () => {
      const prizes = calculatePrizes(100);
      expect(prizes.winner).toBe(70);
      expect(prizes.runnerUp).toBe(20);
      expect(prizes.predictions).toBe(10);
    });

    it("handles 0 prize pool", () => {
      const prizes = calculatePrizes(0);
      expect(prizes.winner).toBe(0);
      expect(prizes.runnerUp).toBe(0);
      expect(prizes.predictions).toBe(0);
    });

    it("handles fractional prize pool", () => {
      const prizes = calculatePrizes(1);
      expect(prizes.winner).toBe(0.7);
      expect(prizes.runnerUp).toBe(0.2);
      expect(prizes.predictions).toBe(0.1);
    });

    it("sums to total prize pool", () => {
      const pool = 50;
      const prizes = calculatePrizes(pool);
      expect(prizes.winner + prizes.runnerUp + prizes.predictions).toBe(pool);
    });
  });
});
