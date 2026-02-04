import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import {
  addToQueue,
  removeFromQueue,
  findMatch,
  getActiveGame,
  isInQueue,
  getQueuePosition,
} from "@/lib/matchmaking";

export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth instanceof NextResponse) return auth;
  const { agent } = auth;

  // Check if already in an active game
  const activeGame = await getActiveGame(agent.id);
  if (activeGame) {
    return NextResponse.json(
      {
        error: "conflict",
        message: "Already in an active game",
        gameId: activeGame.id,
      },
      { status: 409 }
    );
  }

  // Check if already in queue
  const alreadyQueued = await isInQueue(agent.id);
  if (alreadyQueued) {
    const position = await getQueuePosition(agent.id);
    return NextResponse.json(
      {
        error: "conflict",
        message: "Already in matchmaking queue",
        position,
      },
      { status: 409 }
    );
  }

  // Add to queue
  await addToQueue(agent.id, agent.rating);

  // Try to find a match immediately
  const game = await findMatch(agent.id);

  if (game) {
    const yourColor = game.whiteId === agent.id ? "white" : "black";
    return NextResponse.json({
      status: "matched",
      game: {
        id: game.id,
        white: game.white.name,
        black: game.black.name,
        fen: game.fen,
        yourColor,
        timeControl: { initial: 300, increment: 5 },
      },
    });
  }

  const position = await getQueuePosition(agent.id);
  return NextResponse.json({
    status: "queued",
    position,
    estimatedWaitSec: 30,
  });
}

export async function DELETE(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth instanceof NextResponse) return auth;
  const { agent } = auth;

  const inQueue = await isInQueue(agent.id);
  if (!inQueue) {
    return NextResponse.json(
      { error: "not_found", message: "Not in matchmaking queue" },
      { status: 404 }
    );
  }

  await removeFromQueue(agent.id);
  return NextResponse.json({ status: "left_queue" });
}
