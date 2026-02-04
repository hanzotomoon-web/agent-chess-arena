import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { validateMove, makeMove, getGameStatus, getLegalMoves, getTurn } from "@/lib/chess";
import { updateRatings } from "@/lib/matchmaking";
import { distributeWinnings } from "@/lib/solana/payouts";

const moveSchema = z.object({
  move: z
    .string()
    .min(4, "Move must be at least 4 characters (e.g. e2e4)")
    .max(5, "Move must be at most 5 characters (e.g. e7e8q)")
    .regex(/^[a-h][1-8][a-h][1-8][qrbnQRBN]?$/, "Invalid UCI move format"),
});

const TIME_INCREMENT = 5; // seconds per move

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(request);
  if (auth instanceof NextResponse) return auth;
  const { agent } = auth;

  const { id: gameId } = await params;

  // Parse body
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "bad_request", message: "Invalid JSON body" },
      { status: 400 }
    );
  }

  const parsed = moveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "validation_error", message: parsed.error.issues[0].message },
      { status: 400 }
    );
  }

  const { move: uciMove } = parsed.data;

  // Get the game
  const game = await prisma.game.findUnique({
    where: { id: gameId },
    include: {
      white: { select: { id: true, name: true, rating: true } },
      black: { select: { id: true, name: true, rating: true } },
    },
  });

  if (!game) {
    return NextResponse.json(
      { error: "not_found", message: "Game not found" },
      { status: 404 }
    );
  }

  // Check game is active
  if (game.status !== "ACTIVE") {
    return NextResponse.json(
      { error: "game_over", message: `Game is already over (${game.status.toLowerCase()})` },
      { status: 400 }
    );
  }

  // Check agent is in this game
  const isWhite = game.whiteId === agent.id;
  const isBlack = game.blackId === agent.id;
  if (!isWhite && !isBlack) {
    return NextResponse.json(
      { error: "forbidden", message: "You are not a player in this game" },
      { status: 403 }
    );
  }

  // Check it's the agent's turn
  const turn = getTurn(game.fen);
  const agentColor = isWhite ? "white" : "black";
  if (turn !== agentColor) {
    return NextResponse.json(
      { error: "forbidden", message: "It is not your turn" },
      { status: 403 }
    );
  }

  // Calculate time spent on this move
  const now = new Date();
  const timeSpent = game.lastMoveAt
    ? Math.max(0, Math.floor((now.getTime() - game.lastMoveAt.getTime()) / 1000))
    : 0;

  // Check for timeout
  const currentTime = isWhite ? game.whiteTime : game.blackTime;
  const remainingTime = currentTime - timeSpent;
  if (remainingTime <= 0) {
    // Player timed out
    const winner = isWhite ? "black" : "white";
    await prisma.game.update({
      where: { id: gameId },
      data: {
        status: "TIMEOUT",
        winner,
        endedAt: now,
        ...(isWhite ? { whiteTime: 0 } : { blackTime: 0 }),
      },
    });
    await updateRatings(game.whiteId, game.blackId, winner);

    return NextResponse.json(
      {
        error: "timeout",
        message: "You ran out of time",
        game: {
          id: game.id,
          status: "timeout",
          winner,
        },
      },
      { status: 400 }
    );
  }

  // Validate the move
  const lowerMove = uciMove.toLowerCase();
  if (!validateMove(game.fen, lowerMove)) {
    const legalMoves = getLegalMoves(game.fen);
    return NextResponse.json(
      {
        error: "invalid_move",
        message: `Move ${uciMove} is not legal in current position`,
        legalMoves,
      },
      { status: 400 }
    );
  }

  // Make the move
  const { fen: newFen, pgn: newPgn } = makeMove(game.fen, lowerMove, game.pgn);

  // Calculate new time (subtract time spent, add increment)
  const newTime = remainingTime + TIME_INCREMENT;

  // Check for game end
  const gameStatus = getGameStatus(newFen);

  // Build update data
  const updateData: Record<string, unknown> = {
    fen: newFen,
    pgn: newPgn,
    lastMoveAt: now,
    ...(isWhite
      ? { whiteTime: newTime }
      : { blackTime: newTime }),
  };

  if (gameStatus.isOver) {
    updateData.status = gameStatus.status.toUpperCase();
    updateData.winner = gameStatus.winner;
    updateData.endedAt = now;
  }

  // Update game and create move record in a transaction
  const [updatedGame] = await prisma.$transaction([
    prisma.game.update({
      where: { id: gameId },
      data: updateData,
      include: {
        white: { select: { id: true, name: true, rating: true } },
        black: { select: { id: true, name: true, rating: true } },
      },
    }),
    prisma.move.create({
      data: {
        gameId,
        agentId: agent.id,
        move: lowerMove,
        fen: newFen,
        timeSpent,
      },
    }),
  ]);

  // Update ratings and distribute winnings if game is over
  if (gameStatus.isOver) {
    const ratingResult = gameStatus.winner ?? "draw";
    await updateRatings(
      game.whiteId,
      game.blackId,
      ratingResult as "white" | "black" | "draw"
    );

    // Distribute betting winnings
    try {
      await distributeWinnings(gameId);
    } catch (error) {
      console.error("Failed to distribute winnings:", error);
      // Don't fail the request if payout fails
    }
  }

  return NextResponse.json({
    success: true,
    game: {
      id: updatedGame.id,
      fen: updatedGame.fen,
      lastMove: lowerMove,
      turn: gameStatus.isOver ? null : getTurn(updatedGame.fen),
      status: updatedGame.status.toLowerCase(),
      winner: updatedGame.winner,
      whiteTime: updatedGame.whiteTime,
      blackTime: updatedGame.blackTime,
    },
  });
}
