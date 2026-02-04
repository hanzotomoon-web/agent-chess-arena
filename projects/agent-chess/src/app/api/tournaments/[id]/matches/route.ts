// Manage tournament matches
import { NextRequest, NextResponse } from "next/server";
import { startMatch, completeMatch, handleDrawMatch } from "@/lib/tournament";
import { prisma } from "@/lib/prisma";
import { TournamentMatchStatus } from "@prisma/client";

// Get matches for tournament
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: tournamentId } = await params;
    const searchParams = request.nextUrl.searchParams;
    const status = searchParams.get("status") as TournamentMatchStatus | null;
    const round = searchParams.get("round");

    const where: {
      tournamentId: string;
      status?: TournamentMatchStatus;
      round?: number;
    } = { tournamentId };

    if (status) where.status = status;
    if (round) where.round = parseInt(round);

    const matches = await prisma.tournamentMatch.findMany({
      where,
      include: {
        game: {
          select: {
            id: true,
            status: true,
            winner: true,
            white: { select: { id: true, name: true } },
            black: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: [{ round: "asc" }, { position: "asc" }],
    });

    return NextResponse.json({ matches });
  } catch (error) {
    console.error("Failed to fetch matches:", error);
    return NextResponse.json(
      { error: "Failed to fetch matches" },
      { status: 500 }
    );
  }
}

// Start a specific match or complete it
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: tournamentId } = await params;
    const body = await request.json();
    const { action, matchId, winnerId } = body;

    if (!matchId) {
      return NextResponse.json(
        { error: "matchId is required" },
        { status: 400 }
      );
    }

    // Verify match belongs to tournament
    const match = await prisma.tournamentMatch.findUnique({
      where: { id: matchId },
    });

    if (!match || match.tournamentId !== tournamentId) {
      return NextResponse.json(
        { error: "Match not found in tournament" },
        { status: 404 }
      );
    }

    let result;

    switch (action) {
      case "start":
        result = await startMatch(matchId);
        return NextResponse.json({
          message: "Match started",
          match: result,
        });

      case "complete":
        if (!winnerId) {
          return NextResponse.json(
            { error: "winnerId is required to complete match" },
            { status: 400 }
          );
        }
        result = await completeMatch(matchId, winnerId);
        return NextResponse.json({
          message: "Match completed, winner advances",
          match: result,
        });

      case "draw":
        result = await handleDrawMatch(matchId);
        return NextResponse.json({
          message: "Match reset for rematch",
          match: result,
        });

      default:
        return NextResponse.json(
          { error: "Invalid action. Use: start, complete, or draw" },
          { status: 400 }
        );
    }
  } catch (error) {
    console.error("Failed to process match:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to process" },
      { status: 400 }
    );
  }
}
