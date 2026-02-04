import { Chess } from "chess.js";

export type GameStatusResult = {
  isOver: boolean;
  status: "active" | "checkmate" | "stalemate" | "draw";
  winner: "white" | "black" | null;
};

/**
 * Convert a UCI move string (e.g. "e2e4", "e7e8q") to chess.js move object.
 */
function uciToMove(uci: string): { from: string; to: string; promotion?: string } {
  const from = uci.slice(0, 2);
  const to = uci.slice(2, 4);
  const promotion = uci.length > 4 ? uci[4] : undefined;
  return { from, to, promotion };
}

/**
 * Convert a chess.js move object back to UCI string.
 */
function moveToUci(move: { from: string; to: string; promotion?: string }): string {
  return move.from + move.to + (move.promotion ?? "");
}

/**
 * Validate whether a move is legal in the given position.
 */
export function validateMove(fen: string, uciMove: string): boolean {
  const chess = new Chess(fen);
  const move = uciToMove(uciMove);
  try {
    const result = chess.move(move);
    return result !== null;
  } catch {
    return false;
  }
}

/**
 * Apply a move and return the new FEN and PGN.
 * Throws if the move is illegal.
 */
export function makeMove(
  fen: string,
  uciMove: string,
  existingPgn?: string
): { fen: string; pgn: string; san: string } {
  // To get correct PGN continuity, we replay from PGN if provided
  const chess = new Chess(fen);
  const move = uciToMove(uciMove);
  const result = chess.move(move);
  if (!result) {
    throw new Error(`Illegal move: ${uciMove} in position ${fen}`);
  }

  // Build PGN by appending SAN to existing PGN
  let pgn = existingPgn ?? "";
  const moveNumber = Math.ceil(chess.moveNumber() / 1);
  // chess.js moveNumber() returns the current full move number
  // After white moves, turn is 'b'; after black moves, turn is 'w'
  const isBlackMove = chess.turn() === "w"; // turn flipped after move
  if (!isBlackMove) {
    // White just moved
    pgn += (pgn ? " " : "") + chess.moveNumber() + ". " + result.san;
  } else {
    // Black just moved
    pgn += " " + result.san;
  }

  return { fen: chess.fen(), pgn: pgn.trim(), san: result.san };
}

/**
 * Check the game status for the given position.
 */
export function getGameStatus(fen: string): GameStatusResult {
  const chess = new Chess(fen);

  if (chess.isCheckmate()) {
    // The side to move is in checkmate, so the other side wins
    const winner = chess.turn() === "w" ? "black" : "white";
    return { isOver: true, status: "checkmate", winner };
  }

  if (chess.isStalemate()) {
    return { isOver: true, status: "stalemate", winner: null };
  }

  if (chess.isDraw()) {
    // Covers insufficient material, threefold repetition, 50-move rule
    return { isOver: true, status: "draw", winner: null };
  }

  return { isOver: false, status: "active", winner: null };
}

/**
 * Get all legal moves in UCI format for the given position.
 */
export function getLegalMoves(fen: string): string[] {
  const chess = new Chess(fen);
  const moves = chess.moves({ verbose: true });
  return moves.map((m) => moveToUci(m));
}

/**
 * Get whose turn it is from a FEN string.
 */
export function getTurn(fen: string): "white" | "black" {
  const chess = new Chess(fen);
  return chess.turn() === "w" ? "white" : "black";
}
