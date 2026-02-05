// Betting API - Create pending bets and list bets
// Actual confirmation happens via Helius webhook
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { PublicKey } from "@solana/web3.js";
import {
  createBetTransaction,
  MAX_BET_SOL,
  MIN_BET_SOL,
  calculateOdds,
} from "@/lib/solana/betting";

// POST - Create a pending bet and return unsigned transaction
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { gameId, walletAddress, betOnWhite, amount } = body;

    // Validate inputs
    if (!gameId || !walletAddress || betOnWhite === undefined || !amount) {
      return NextResponse.json(
        { error: "Missing required fields: gameId, walletAddress, betOnWhite, amount" },
        { status: 400 }
      );
    }

    // Validate amount
    if (amount < MIN_BET_SOL || amount > MAX_BET_SOL) {
      return NextResponse.json(
        { error: `Bet must be between ${MIN_BET_SOL} and ${MAX_BET_SOL} SOL` },
        { status: 400 }
      );
    }

    // Validate wallet address
    let userPublicKey: PublicKey;
    try {
      userPublicKey = new PublicKey(walletAddress);
    } catch {
      return NextResponse.json(
        { error: "Invalid wallet address" },
        { status: 400 }
      );
    }

    // Check game exists and is accepting bets
    const game = await prisma.game.findUnique({
      where: { id: gameId },
      include: {
        bets: true,
      },
    });

    if (!game) {
      return NextResponse.json({ error: "Game not found" }, { status: 404 });
    }

    if (game.status !== "ACTIVE" && game.status !== "WAITING") {
      return NextResponse.json(
        { error: "Game is not accepting bets" },
        { status: 400 }
      );
    }

    // Create or get user
    const user = await prisma.user.upsert({
      where: { walletAddress },
      update: {},
      create: { walletAddress },
    });

    // Check user hasn't already bet on this game (including pending bets)
    const existingBet = game.bets.find((bet) => bet.userId === user.id);
    if (existingBet) {
      return NextResponse.json(
        { error: "You already have a bet on this game" },
        { status: 400 }
      );
    }

    // Create pending bet in database FIRST
    const bet = await prisma.bet.create({
      data: {
        userId: user.id,
        gameId,
        betOnWhite,
        amount,
        status: "PENDING",
      },
    });

    // Create unsigned transaction with memo containing betId
    const transaction = await createBetTransaction(userPublicKey, amount, bet.id);

    // Serialize transaction to base64
    const transactionBase64 = Buffer.from(transaction.serialize()).toString("base64");

    // Store transaction in bet record for later verification
    await prisma.bet.update({
      where: { id: bet.id },
      data: { transaction: transactionBase64 },
    });

    // Calculate current odds for display
    const allBets = [...game.bets, { betOnWhite, amount }];
    const totalWhite = allBets
      .filter((b) => b.betOnWhite)
      .reduce((sum, b) => sum + b.amount, 0);
    const totalBlack = allBets
      .filter((b) => !b.betOnWhite)
      .reduce((sum, b) => sum + b.amount, 0);
    const odds = calculateOdds(totalWhite, totalBlack);

    return NextResponse.json({
      bet: {
        id: bet.id,
        gameId: bet.gameId,
        betOnWhite: bet.betOnWhite,
        amount: bet.amount,
        status: bet.status,
        potentialPayout: bet.amount * (betOnWhite ? odds.whiteOdds : odds.blackOdds),
      },
      transaction: transactionBase64,
      odds,
      message: "Sign and submit this transaction. Bet will be confirmed via webhook.",
    });
  } catch (error) {
    console.error("Failed to create bet:", error);
    return NextResponse.json(
      { error: "Failed to create bet" },
      { status: 500 }
    );
  }
}

// GET - Get bets for a game or user
export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const gameId = searchParams.get("gameId");
  const walletAddress = searchParams.get("wallet");

  try {
    if (gameId) {
      // Get confirmed bets for a specific game (exclude unconfirmed pending bets)
      const bets = await prisma.bet.findMany({
        where: {
          gameId,
          // Only include bets that have been confirmed (have a txSignature)
          // OR are in a terminal state (WON, LOST, REFUNDED)
          OR: [
            { txSignature: { not: null } },
            { status: { in: ["WON", "LOST", "REFUNDED"] } },
          ],
        },
        include: {
          user: { select: { walletAddress: true } },
        },
      });

      const totalWhite = bets
        .filter((b) => b.betOnWhite)
        .reduce((sum, b) => sum + b.amount, 0);
      const totalBlack = bets
        .filter((b) => !b.betOnWhite)
        .reduce((sum, b) => sum + b.amount, 0);

      return NextResponse.json({
        bets: bets.map((b) => ({
          id: b.id,
          wallet: b.user.walletAddress.slice(0, 4) + "..." + b.user.walletAddress.slice(-4),
          betOnWhite: b.betOnWhite,
          amount: b.amount,
          status: b.status,
        })),
        totals: { white: totalWhite, black: totalBlack },
        odds: calculateOdds(totalWhite, totalBlack),
        count: bets.length,
      });
    }

    if (walletAddress) {
      // Get user's bets (including pending ones for their own view)
      const user = await prisma.user.findUnique({
        where: { walletAddress },
        include: {
          bets: {
            include: {
              game: {
                include: {
                  white: { select: { name: true } },
                  black: { select: { name: true } },
                },
              },
            },
            orderBy: { createdAt: "desc" },
          },
        },
      });

      if (!user) {
        return NextResponse.json({ bets: [] });
      }

      return NextResponse.json({
        bets: user.bets.map((b) => ({
          id: b.id,
          gameId: b.gameId,
          game: {
            white: b.game.white.name,
            black: b.game.black.name,
            status: b.game.status,
            winner: b.game.winner,
          },
          betOnWhite: b.betOnWhite,
          amount: b.amount,
          status: b.status,
          confirmed: !!b.txSignature,
          payout: b.payout,
          createdAt: b.createdAt,
        })),
      });
    }

    return NextResponse.json({ error: "Provide gameId or wallet" }, { status: 400 });
  } catch (error) {
    console.error("Failed to fetch bets:", error);
    return NextResponse.json({ error: "Failed to fetch bets" }, { status: 500 });
  }
}
