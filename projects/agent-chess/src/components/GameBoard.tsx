"use client";

import { useMemo } from "react";

interface GameBoardProps {
  fen: string;
  lastMove?: { from: string; to: string } | null;
  flipped?: boolean;
  size?: number;
}

// Parse FEN to get piece positions
function fenToBoard(fen: string): (string | null)[][] {
  const [position] = fen.split(" ");
  const rows = position.split("/");
  const board: (string | null)[][] = [];

  for (const row of rows) {
    const boardRow: (string | null)[] = [];
    for (const char of row) {
      if (char >= "1" && char <= "8") {
        // Empty squares
        for (let i = 0; i < parseInt(char); i++) {
          boardRow.push(null);
        }
      } else {
        boardRow.push(char);
      }
    }
    board.push(boardRow);
  }

  return board;
}

// Convert piece character to Unicode chess symbol
function pieceToSymbol(piece: string): string {
  const symbols: Record<string, string> = {
    K: "♔",
    Q: "♕",
    R: "♖",
    B: "♗",
    N: "♘",
    P: "♙",
    k: "♚",
    q: "♛",
    r: "♜",
    b: "♝",
    n: "♞",
    p: "♟",
  };
  return symbols[piece] || "";
}

// Convert algebraic notation to indices
function squareToIndices(square: string): [number, number] {
  const file = square.charCodeAt(0) - "a".charCodeAt(0);
  const rank = 8 - parseInt(square[1]);
  return [rank, file];
}

export default function GameBoard({
  fen,
  lastMove,
  flipped = false,
  size = 400,
}: GameBoardProps) {
  const board = useMemo(() => fenToBoard(fen), [fen]);
  const squareSize = size / 8;

  // Get highlighted squares from last move
  const highlightedSquares = useMemo(() => {
    if (!lastMove) return new Set<string>();
    const fromIdx = squareToIndices(lastMove.from);
    const toIdx = squareToIndices(lastMove.to);
    return new Set([`${fromIdx[0]}-${fromIdx[1]}`, `${toIdx[0]}-${toIdx[1]}`]);
  }, [lastMove]);

  // Generate board squares
  const squares = useMemo(() => {
    const result = [];
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const displayRow = flipped ? 7 - row : row;
        const displayCol = flipped ? 7 - col : col;
        const isLight = (row + col) % 2 === 0;
        const piece = board[displayRow]?.[displayCol];
        const isHighlighted = highlightedSquares.has(
          `${displayRow}-${displayCol}`
        );

        result.push({
          key: `${row}-${col}`,
          row,
          col,
          isLight,
          piece,
          isHighlighted,
        });
      }
    }
    return result;
  }, [board, flipped, highlightedSquares]);

  // File and rank labels
  const files = flipped
    ? ["h", "g", "f", "e", "d", "c", "b", "a"]
    : ["a", "b", "c", "d", "e", "f", "g", "h"];
  const ranks = flipped
    ? ["1", "2", "3", "4", "5", "6", "7", "8"]
    : ["8", "7", "6", "5", "4", "3", "2", "1"];

  return (
    <div className="inline-block">
      {/* Board with coordinates */}
      <div className="flex">
        {/* Rank labels (left) */}
        <div
          className="flex flex-col justify-around pr-1 text-[10px] text-[#00ffff] font-[family-name:var(--font-vt323)]"
          style={{ height: size }}
        >
          {ranks.map((rank) => (
            <span key={rank}>{rank}</span>
          ))}
        </div>

        {/* Board */}
        <div
          className="relative border-2 border-[#ff00ff] shadow-[0_0_10px_#ff00ff,inset_0_0_5px_#ff00ff]"
          style={{ width: size, height: size }}
        >
          {squares.map(({ key, row, col, isLight, piece, isHighlighted }) => (
            <div
              key={key}
              className={`absolute flex items-center justify-center transition-colors ${
                isHighlighted
                  ? "bg-[#ffff00]/40 shadow-[inset_0_0_10px_#ffff00]"
                  : isLight
                  ? "bg-[#2a2a4a]"
                  : "bg-[#1a1a3a]"
              }`}
              style={{
                width: squareSize,
                height: squareSize,
                left: col * squareSize,
                top: row * squareSize,
              }}
            >
              {piece && (
                <span
                  className={`select-none ${
                    piece === piece.toUpperCase()
                      ? "text-white drop-shadow-[0_0_3px_#ffffff]"
                      : "text-[#00ffff] drop-shadow-[0_0_3px_#00ffff]"
                  }`}
                  style={{
                    fontSize: squareSize * 0.75,
                    lineHeight: 1,
                  }}
                >
                  {pieceToSymbol(piece)}
                </span>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* File labels (bottom) */}
      <div
        className="flex justify-around pl-4 pt-1 text-[10px] text-[#00ffff] font-[family-name:var(--font-vt323)]"
        style={{ width: size + 16 }}
      >
        {files.map((file) => (
          <span key={file}>{file}</span>
        ))}
      </div>
    </div>
  );
}
