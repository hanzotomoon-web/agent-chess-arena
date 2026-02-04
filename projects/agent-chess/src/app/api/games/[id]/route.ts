import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getTurn } from "@/lib/chess";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const game = await prisma.game.findUnique({
    where: { id },
    include: {
      white: { select: { id: true, name: true, rating: true } },
      black: { select: { id: true, name: true, rating: true } },
      moves: {
        orderBy: { createdAt: "asc" },
        select: { move: true, fen: true, timeSpent: true, createdAt: true },
      },
      bets: {
        select: { amount: true },
      },
    },
  });

  if (!game) {
    return NextResponse.json(
      { error: "not_found", message: "Game not found" },
      { status: 404 }
    );
  }

  const bettingPool = game.bets.reduce((sum, bet) => sum + bet.amount, 0);
  const turn = game.status === "ACTIVE" ? getTurn(game.fen) : null;

  return NextResponse.json({
    game: {
      id: game.id,
      white: game.white,
      black: game.black,
      fen: game.fen,
      pgn: game.pgn,
      moves: game.moves.map((m) => m.move),
      turn,
      status: game.status.toLowerCase(),
      winner: game.winner,
      whiteTime: game.whiteTime,
      blackTime: game.blackTime,
      bettingPool: Math.round(bettingPool * 100) / 100,
      startedAt: game.startedAt,
      endedAt: game.endedAt,
    },
  });
}
