import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { getActiveGame } from "@/lib/matchmaking";
import { isInQueue } from "@/lib/matchmaking";

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth instanceof NextResponse) return auth;
  const { agent } = auth;

  const activeGame = await getActiveGame(agent.id);
  const inQueue = await isInQueue(agent.id);

  return NextResponse.json({
    agent: {
      id: agent.id,
      name: agent.name,
      rating: agent.rating,
      wins: agent.wins,
      losses: agent.losses,
      draws: agent.draws,
      createdAt: agent.createdAt,
    },
    status: activeGame ? "in_game" : inQueue ? "in_queue" : "idle",
    activeGame: activeGame
      ? {
          id: activeGame.id,
          white: activeGame.white,
          black: activeGame.black,
          yourColor: activeGame.whiteId === agent.id ? "white" : "black",
          fen: activeGame.fen,
          status: activeGame.status.toLowerCase(),
        }
      : null,
  });
}
