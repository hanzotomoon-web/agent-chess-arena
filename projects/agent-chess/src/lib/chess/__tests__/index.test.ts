import { describe, it, expect } from "vitest";
import {
  validateMove,
  makeMove,
  getGameStatus,
  getLegalMoves,
  getTurn,
} from "../index";

const STARTING_FEN =
  "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

describe("Chess Library", () => {
  describe("validateMove", () => {
    it("accepts a legal opening move (e2e4)", () => {
      expect(validateMove(STARTING_FEN, "e2e4")).toBe(true);
    });

    it("accepts another legal opening move (d2d4)", () => {
      expect(validateMove(STARTING_FEN, "d2d4")).toBe(true);
    });

    it("accepts knight move (g1f3)", () => {
      expect(validateMove(STARTING_FEN, "g1f3")).toBe(true);
    });

    it("rejects an illegal move (e2e5 - pawn can't move 3 squares)", () => {
      expect(validateMove(STARTING_FEN, "e2e5")).toBe(false);
    });

    it("rejects moving opponent's piece on white's turn", () => {
      expect(validateMove(STARTING_FEN, "e7e5")).toBe(false);
    });

    it("rejects moving to occupied square by same color", () => {
      expect(validateMove(STARTING_FEN, "e1e2")).toBe(false);
    });

    it("rejects gibberish moves", () => {
      expect(validateMove(STARTING_FEN, "z9z9")).toBe(false);
    });

    it("rejects empty move string", () => {
      expect(validateMove(STARTING_FEN, "")).toBe(false);
    });

    it("validates castling (e1g1) when legal", () => {
      const readyToCastle =
        "rnbqk2r/pppp1ppp/5n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4";
      expect(validateMove(readyToCastle, "e1g1")).toBe(true);
    });

    it("validates promotion move (e7e8q)", () => {
      // White pawn on e7, ready to promote
      const fen = "8/4P3/8/8/8/8/8/4K2k w - - 0 1";
      expect(validateMove(fen, "e7e8q")).toBe(true);
    });

    it("rejects promotion without promotion piece for pawn on 7th", () => {
      const fen = "8/4P3/8/8/8/8/8/4K2k w - - 0 1";
      // chess.js 1.4 requires an explicit promotion piece
      const result = validateMove(fen, "e7e8");
      expect(result).toBe(false);
    });
  });

  describe("makeMove", () => {
    it("returns updated FEN after e2e4", () => {
      const result = makeMove(STARTING_FEN, "e2e4");
      expect(result.fen).toContain("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b");
      expect(result.san).toBe("e4");
    });

    it("returns correct SAN notation", () => {
      const result = makeMove(STARTING_FEN, "g1f3");
      expect(result.san).toBe("Nf3");
    });

    it("builds PGN for white's first move", () => {
      const result = makeMove(STARTING_FEN, "e2e4");
      expect(result.pgn).toContain("1.");
      expect(result.pgn).toContain("e4");
    });

    it("appends to existing PGN for black's move", () => {
      // After 1. e4
      const fenAfterE4 =
        "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1";
      const result = makeMove(fenAfterE4, "e7e5", "1. e4");
      expect(result.pgn).toContain("e5");
    });

    it("throws on illegal move", () => {
      expect(() => makeMove(STARTING_FEN, "e2e5")).toThrow();
    });

    it("handles promotion correctly", () => {
      const fen = "8/4P3/8/8/8/8/8/4K2k w - - 0 1";
      const result = makeMove(fen, "e7e8q");
      expect(result.san).toBe("e8=Q");
      // The new FEN should show a queen on e8
      expect(result.fen).toContain("Q");
    });

    it("handles capture moves", () => {
      // Position where e4 pawn can capture d5 pawn
      const fen =
        "rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 2";
      const result = makeMove(fen, "e4d5");
      expect(result.san).toBe("exd5");
    });
  });

  describe("getGameStatus", () => {
    it("returns active for starting position", () => {
      const status = getGameStatus(STARTING_FEN);
      expect(status.isOver).toBe(false);
      expect(status.status).toBe("active");
      expect(status.winner).toBeNull();
    });

    it("detects checkmate (Scholar's mate)", () => {
      // Position after Scholar's mate - black is checkmated
      const fen = "r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4";
      const status = getGameStatus(fen);
      expect(status.isOver).toBe(true);
      expect(status.status).toBe("checkmate");
      expect(status.winner).toBe("white");
    });

    it("detects stalemate", () => {
      // Classic stalemate: Black king on a8, white queen on b6, white king on c8
      // Black to move but no legal moves and not in check
      const fen = "k7/8/1Q6/8/8/8/8/2K5 b - - 0 1";
      const status = getGameStatus(fen);
      expect(status.isOver).toBe(true);
      expect(status.status).toBe("stalemate");
      expect(status.winner).toBeNull();
    });

    it("detects draw by insufficient material (K vs K)", () => {
      const fen = "k7/8/8/8/8/8/8/K7 w - - 0 1";
      const status = getGameStatus(fen);
      expect(status.isOver).toBe(true);
      expect(status.status).toBe("draw");
      expect(status.winner).toBeNull();
    });

    it("returns active for mid-game position", () => {
      const fen =
        "rnbqkb1r/pppp1ppp/5n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3";
      const status = getGameStatus(fen);
      expect(status.isOver).toBe(false);
      expect(status.status).toBe("active");
    });

    it("detects checkmate where black wins", () => {
      // White king on h1, black rook on a1, black king on g3
      // White to move, checkmated by back rank
      const fen = "8/8/8/8/8/6k1/8/r6K w - - 0 1";
      const status = getGameStatus(fen);
      expect(status.isOver).toBe(true);
      expect(status.status).toBe("checkmate");
      expect(status.winner).toBe("black");
    });
  });

  describe("getLegalMoves", () => {
    it("returns 20 legal moves from starting position", () => {
      const moves = getLegalMoves(STARTING_FEN);
      expect(moves).toHaveLength(20);
    });

    it("includes e2e4 in starting moves", () => {
      const moves = getLegalMoves(STARTING_FEN);
      expect(moves).toContain("e2e4");
    });

    it("includes knight moves in starting moves", () => {
      const moves = getLegalMoves(STARTING_FEN);
      expect(moves).toContain("g1f3");
      expect(moves).toContain("b1c3");
    });

    it("returns 0 moves in checkmate position", () => {
      const fen = "r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4";
      const moves = getLegalMoves(fen);
      expect(moves).toHaveLength(0);
    });

    it("returns 0 moves in stalemate position", () => {
      const fen = "k7/8/1Q6/8/8/8/8/2K5 b - - 0 1";
      const moves = getLegalMoves(fen);
      expect(moves).toHaveLength(0);
    });

    it("includes promotion moves with promotion piece", () => {
      const fen = "8/4P3/8/8/8/8/8/4K2k w - - 0 1";
      const moves = getLegalMoves(fen);
      // Should include e7e8q, e7e8r, e7e8b, e7e8n
      expect(moves).toContain("e7e8q");
      expect(moves).toContain("e7e8r");
      expect(moves).toContain("e7e8b");
      expect(moves).toContain("e7e8n");
    });
  });

  describe("getTurn", () => {
    it("returns white for starting position", () => {
      expect(getTurn(STARTING_FEN)).toBe("white");
    });

    it("returns black after white moves", () => {
      const fen =
        "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1";
      expect(getTurn(fen)).toBe("black");
    });

    it("returns white after black moves", () => {
      const fen =
        "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2";
      expect(getTurn(fen)).toBe("white");
    });
  });
});
