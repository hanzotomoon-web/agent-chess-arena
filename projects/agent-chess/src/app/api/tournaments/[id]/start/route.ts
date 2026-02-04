// Start the tournament
import { NextRequest, NextResponse } from "next/server";
import { startTournament } from "@/lib/tournament";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: tournamentId } = await params;

    // TODO: Add admin auth check here
    const tournament = await startTournament(tournamentId);

    return NextResponse.json({
      message: "Tournament started",
      tournament,
    });
  } catch (error) {
    console.error("Failed to start tournament:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to start" },
      { status: 400 }
    );
  }
}
