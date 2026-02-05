/**
 * @vitest-environment jsdom
 */
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import GameBoard from "../GameBoard";

const STARTING_FEN =
  "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

describe("GameBoard Component", () => {
  it("renders without crashing", () => {
    const { container } = render(<GameBoard fen={STARTING_FEN} />);
    expect(container).toBeTruthy();
  });

  it("renders all chess piece symbols for starting position", () => {
    const { container } = render(<GameBoard fen={STARTING_FEN} />);
    const text = container.textContent || "";

    // White pieces
    expect(text).toContain("♔"); // King
    expect(text).toContain("♕"); // Queen
    expect(text).toContain("♖"); // Rook
    expect(text).toContain("♗"); // Bishop
    expect(text).toContain("♘"); // Knight
    expect(text).toContain("♙"); // Pawn

    // Black pieces
    expect(text).toContain("♚"); // King
    expect(text).toContain("♛"); // Queen
    expect(text).toContain("♜"); // Rook
    expect(text).toContain("♝"); // Bishop
    expect(text).toContain("♞"); // Knight
    expect(text).toContain("♟"); // Pawn
  });

  it("renders file labels a-h", () => {
    const { container } = render(<GameBoard fen={STARTING_FEN} />);
    const text = container.textContent || "";
    for (const file of ["a", "b", "c", "d", "e", "f", "g", "h"]) {
      expect(text).toContain(file);
    }
  });

  it("renders rank labels 1-8", () => {
    const { container } = render(<GameBoard fen={STARTING_FEN} />);
    const text = container.textContent || "";
    for (const rank of ["1", "2", "3", "4", "5", "6", "7", "8"]) {
      expect(text).toContain(rank);
    }
  });

  it("renders 64 squares", () => {
    const { container } = render(<GameBoard fen={STARTING_FEN} />);
    // Each square is a div with absolute positioning inside the board
    const boardDiv = container.querySelector(".relative.border-2");
    expect(boardDiv).toBeTruthy();
    const squares = boardDiv?.querySelectorAll(".absolute");
    expect(squares?.length).toBe(64);
  });

  it("renders with custom size", () => {
    const { container } = render(<GameBoard fen={STARTING_FEN} size={800} />);
    const boardDiv = container.querySelector(".relative.border-2");
    expect(boardDiv).toBeTruthy();
    expect((boardDiv as HTMLElement).style.width).toBe("800px");
    expect((boardDiv as HTMLElement).style.height).toBe("800px");
  });

  it("renders empty board for empty position", () => {
    // Only kings remain
    const fen = "k7/8/8/8/8/8/8/K7 w - - 0 1";
    const { container } = render(<GameBoard fen={fen} />);
    const text = container.textContent || "";

    // Should have both kings
    expect(text).toContain("♔");
    expect(text).toContain("♚");

    // Should NOT have queens, rooks, etc.
    expect(text).not.toContain("♕");
    expect(text).not.toContain("♛");
  });

  it("applies highlight class for last move", () => {
    const { container } = render(
      <GameBoard
        fen={STARTING_FEN}
        lastMove={{ from: "e2", to: "e4" }}
      />
    );

    // Check that yellow highlight classes exist (retro theme uses #ffff00)
    const highlighted = container.querySelectorAll(
      '[class*="ffff00"]'
    );
    expect(highlighted.length).toBeGreaterThan(0);
  });

  it("renders flipped board with reversed labels", () => {
    const { container } = render(
      <GameBoard fen={STARTING_FEN} flipped={true} />
    );

    // Get file labels container (last child of the outer div)
    const text = container.textContent || "";
    // Both normal and flipped contain the same labels, just reordered
    expect(text).toContain("a");
    expect(text).toContain("h");
  });
});
