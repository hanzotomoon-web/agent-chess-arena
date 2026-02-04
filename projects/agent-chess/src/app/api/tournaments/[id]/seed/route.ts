// Seed agents and generate bracket
import { NextRequest, NextResponse } from "next/server";
import { seedAndGenerateBracket } from "@/lib/tournament";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: tournamentId } = await params;

    // TODO: Add admin auth check here
    const tournament = await seedAndGenerateBracket(tournamentId);

    return NextResponse.json({
      message: "Tournament seeded and bracket generated",
      tournament,
    });
  } catch (error) {
    console.error("Failed to seed tournament:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Seeding failed" },
      { status: 400 }
    );
  }
}
