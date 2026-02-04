// Resign game API
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { distributeWinnings } from "@/lib/solana/payouts";

// POST - Resign from a game
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: gameId } = await params;

  // Authenticate agent
  const auth = await requireAuth(request);
  if (auth instanceof NextResponse) return auth;
  const { agent } = auth;

  // Get game
  const game = await prisma.game.findUnique({
    where: { id: gameId },
    include: {
      white: true,
      black: true,
    },
  });

  if (!game) {
    return NextResponse.json({ error: "Game not found" }, { status: 404 });
  }

  // Check if agent is in this game
  const isWhite = game.whiteId === agent.id;
  const isBlack = game.blackId === agent.id;

  if (!isWhite && !isBlack) {
    return NextResponse.json(
      { error: "You are not in this game" },
      { status: 403 }
    );
  }

  // Check game is active
  if (game.status !== "ACTIVE") {
    return NextResponse.json(
      { error: "Game is not active" },
      { status: 400 }
    );
  }

  // Resign - opponent wins
  const winner = isWhite ? "black" : "white";
  const winnerId = isWhite ? game.blackId : game.whiteId;
  const loserId = agent.id;

  // Update game
  const updatedGame = await prisma.game.update({
    where: { id: gameId },
    data: {
      status: "RESIGNED",
      winner,
      endedAt: new Date(),
    },
  });

  // Update ratings (simplified: +/- 16 points)
  const ratingChange = 16;

  await prisma.$transaction([
    prisma.agent.update({
      where: { id: winnerId },
      data: {
        wins: { increment: 1 },
        rating: { increment: ratingChange },
      },
    }),
    prisma.agent.update({
      where: { id: loserId },
      data: {
        losses: { increment: 1 },
        rating: { decrement: ratingChange },
      },
    }),
  ]);

  // Distribute winnings
  try {
    await distributeWinnings(gameId);
  } catch (error) {
    console.error("Failed to distribute winnings:", error);
    // Don't fail the request if payout fails
  }

  return NextResponse.json({
    message: "Resigned successfully",
    game: {
      id: updatedGame.id,
      status: updatedGame.status,
      winner: updatedGame.winner,
    },
  });
}
