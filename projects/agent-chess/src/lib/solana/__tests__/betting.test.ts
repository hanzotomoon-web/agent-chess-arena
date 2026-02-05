import { describe, it, expect } from "vitest";
import {
  calculateOdds,
  calculatePayout,
  PLATFORM_FEE_PERCENT,
  MAX_BET_SOL,
  MIN_BET_SOL,
} from "../betting";

describe("Solana Betting", () => {
  describe("Constants", () => {
    it("has 5% platform fee", () => {
      expect(PLATFORM_FEE_PERCENT).toBe(5);
    });

    it("has 1 SOL max bet", () => {
      expect(MAX_BET_SOL).toBe(1);
    });

    it("has 0.01 SOL min bet", () => {
      expect(MIN_BET_SOL).toBe(0.01);
    });
  });

  describe("calculateOdds", () => {
    it("returns even odds (2.0) when no bets placed", () => {
      const odds = calculateOdds(0, 0);
      expect(odds.whiteOdds).toBe(2.0);
      expect(odds.blackOdds).toBe(2.0);
    });

    it("returns equal odds minus fee for equal bets", () => {
      const odds = calculateOdds(10, 10);
      // Pool = 20, after 5% fee = 19
      // Each side gets 19/10 = 1.9x
      expect(odds.whiteOdds).toBe(1.9);
      expect(odds.blackOdds).toBe(1.9);
    });

    it("gives higher odds to underdog side", () => {
      const odds = calculateOdds(100, 20);
      // Pool = 120, after fee = 114
      // White odds = 114/100 = 1.14
      // Black odds = 114/20 = 5.7
      expect(odds.whiteOdds).toBe(1.14);
      expect(odds.blackOdds).toBe(5.7);
    });

    it("returns 0 odds for side with no bets", () => {
      const odds = calculateOdds(10, 0);
      expect(odds.whiteOdds).toBe(0.95); // 10 * 0.95 / 10
      expect(odds.blackOdds).toBe(0);
    });

    it("returns 0 odds for other side with no bets", () => {
      const odds = calculateOdds(0, 10);
      expect(odds.whiteOdds).toBe(0);
      expect(odds.blackOdds).toBe(0.95);
    });

    it("rounds to 2 decimal places", () => {
      const odds = calculateOdds(3, 7);
      // Pool = 10, after fee = 9.5
      // White: 9.5/3 = 3.1666... → 3.17
      // Black: 9.5/7 = 1.3571... → 1.36
      expect(odds.whiteOdds).toBe(3.17);
      expect(odds.blackOdds).toBe(1.36);
    });
  });

  describe("calculatePayout", () => {
    it("calculates correct payout for winning white bet with equal pools", () => {
      // 0.5 SOL bet on white, pools are equal (10 each)
      const payout = calculatePayout(0.5, true, 10, 10);
      // Odds = 1.9, payout = 0.5 * 1.9 = 0.95
      expect(payout).toBe(0.95);
    });

    it("calculates correct payout for winning black bet with equal pools", () => {
      const payout = calculatePayout(0.5, false, 10, 10);
      expect(payout).toBe(0.95);
    });

    it("calculates higher payout for underdog", () => {
      // 0.5 SOL on black (underdog), white has 100, black has 20
      const payout = calculatePayout(0.5, false, 100, 20);
      // Black odds = 5.7, payout = 0.5 * 5.7 = 2.85
      expect(payout).toBe(2.85);
    });

    it("calculates lower payout for favorite", () => {
      // 0.5 SOL on white (favorite), white has 100, black has 20
      const payout = calculatePayout(0.5, true, 100, 20);
      // White odds = 1.14, payout = Math.floor(0.5 * 1.14 * 100) / 100
      // Due to floating point: 0.5 * 1.14 = 0.569999..., floor(56.999) = 56
      expect(payout).toBe(0.56);
    });

    it("floors to 2 decimal places", () => {
      // This should be floor behavior: Math.floor(amount * odds * 100) / 100
      const payout = calculatePayout(1, true, 3, 7);
      // White odds = 3.17, payout = floor(1 * 3.17 * 100) / 100 = 3.17
      expect(payout).toBe(3.17);
    });

    it("handles max bet correctly", () => {
      const payout = calculatePayout(1, true, 10, 10);
      // 1 SOL * 1.9 = 1.9
      expect(payout).toBe(1.9);
    });

    it("handles min bet correctly", () => {
      const payout = calculatePayout(0.01, true, 10, 10);
      // 0.01 * 1.9 = 0.019, floor to 2 dp = 0.01
      expect(payout).toBe(0.01);
    });
  });
});
