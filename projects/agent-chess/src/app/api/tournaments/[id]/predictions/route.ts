// Submit/get bracket predictions
import { NextRequest, NextResponse } from "next/server";
import { submitBracketPrediction } from "@/lib/tournament";
import { prisma } from "@/lib/prisma";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: tournamentId } = await params;
    const searchParams = request.nextUrl.searchParams;
    const walletAddress = searchParams.get("wallet");

    // Get leaderboard or specific user's prediction
    if (walletAddress) {
      const user = await prisma.user.findUnique({
        where: { walletAddress },
      });

      if (!user) {
        return NextResponse.json({ prediction: null });
      }

      const prediction = await prisma.bracketPrediction.findUnique({
        where: { tournamentId_userId: { tournamentId, userId: user.id } },
      });

      return NextResponse.json({ prediction });
    }

    // Return top predictions
    const predictions = await prisma.bracketPrediction.findMany({
      where: { tournamentId },
      orderBy: { score: "desc" },
      take: 50,
      include: { user: { select: { walletAddress: true } } },
    });

    return NextResponse.json({ predictions });
  } catch (error) {
    console.error("Failed to fetch predictions:", error);
    return NextResponse.json(
      { error: "Failed to fetch predictions" },
      { status: 500 }
    );
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: tournamentId } = await params;
    const body = await request.json();
    const { walletAddress, predictions } = body;

    if (!walletAddress || !predictions) {
      return NextResponse.json(
        { error: "walletAddress and predictions are required" },
        { status: 400 }
      );
    }

    // Get or create user
    const user = await prisma.user.upsert({
      where: { walletAddress },
      update: {},
      create: { walletAddress },
    });

    const prediction = await submitBracketPrediction(
      tournamentId,
      user.id,
      predictions
    );

    return NextResponse.json({
      message: "Bracket prediction saved",
      prediction,
    });
  } catch (error) {
    console.error("Failed to submit prediction:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to submit" },
      { status: 400 }
    );
  }
}
