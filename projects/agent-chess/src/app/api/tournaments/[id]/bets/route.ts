// Tournament match betting
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { calculateOdds, MIN_BET_SOL, MAX_BET_SOL } from "@/lib/solana/betting";

// Get bets for a match
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: tournamentId } = await params;
    const searchParams = request.nextUrl.searchParams;
    const matchId = searchParams.get("matchId");

    if (!matchId) {
      return NextResponse.json(
        { error: "matchId query param required" },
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

    // Get bet totals
    const bets = await prisma.tournamentBet.findMany({
      where: { matchId },
    });

    const totals = bets.reduce(
      (acc, bet) => {
        if (bet.betOnAgent1) {
          acc.agent1 += bet.amount;
        } else {
          acc.agent2 += bet.amount;
        }
        return acc;
      },
      { agent1: 0, agent2: 0 }
    );

    const odds = calculateOdds(totals.agent1, totals.agent2);

    return NextResponse.json({
      matchId,
      totals,
      odds: {
        agent1Odds: odds.whiteOdds,
        agent2Odds: odds.blackOdds,
      },
      count: bets.length,
    });
  } catch (error) {
    console.error("Failed to fetch bets:", error);
    return NextResponse.json(
      { error: "Failed to fetch bets" },
      { status: 500 }
    );
  }
}

// Place a bet on a tournament match
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: tournamentId } = await params;
    const body = await request.json();
    const { matchId, walletAddress, betOnAgent1, amount, txSignature } = body;

    // Validation
    if (!matchId || !walletAddress || betOnAgent1 === undefined || !amount || !txSignature) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      );
    }

    if (amount < MIN_BET_SOL || amount > MAX_BET_SOL) {
      return NextResponse.json(
        { error: `Bet must be between ${MIN_BET_SOL} and ${MAX_BET_SOL} SOL` },
        { status: 400 }
      );
    }

    // Verify match
    const match = await prisma.tournamentMatch.findUnique({
      where: { id: matchId },
    });

    if (!match || match.tournamentId !== tournamentId) {
      return NextResponse.json(
        { error: "Match not found in tournament" },
        { status: 404 }
      );
    }

    if (match.status !== "READY" && match.status !== "ACTIVE") {
      return NextResponse.json(
        { error: "Betting is not open for this match" },
        { status: 400 }
      );
    }

    // Get or create user
    const user = await prisma.user.upsert({
      where: { walletAddress },
      update: {},
      create: { walletAddress },
    });

    // Check for duplicate transaction
    const existingBet = await prisma.tournamentBet.findFirst({
      where: { txSignature },
    });

    if (existingBet) {
      return NextResponse.json(
        { error: "Bet already recorded" },
        { status: 409 }
      );
    }

    // Create bet
    const bet = await prisma.tournamentBet.create({
      data: {
        userId: user.id,
        matchId,
        betOnAgent1,
        amount,
        txSignature,
        status: "PENDING",
      },
    });

    return NextResponse.json({
      message: "Bet placed successfully",
      bet,
    });
  } catch (error) {
    console.error("Failed to place bet:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to place bet" },
      { status: 500 }
    );
  }
}
