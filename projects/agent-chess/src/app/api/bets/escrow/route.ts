// Escrow info endpoint
// Transaction creation has moved to POST /api/bets
import { NextResponse } from "next/server";
import {
  ESCROW_PUBLIC_KEY,
  MIN_BET_SOL,
  MAX_BET_SOL,
  getEscrowBalance,
} from "@/lib/solana/betting";

// GET - Get escrow info
export async function GET() {
  try {
    const balance = await getEscrowBalance();

    return NextResponse.json({
      escrowAddress: ESCROW_PUBLIC_KEY.toBase58(),
      minBet: MIN_BET_SOL,
      maxBet: MAX_BET_SOL,
      balance,
      message: "To place a bet, POST to /api/bets with gameId, walletAddress, betOnWhite, and amount",
    });
  } catch (error) {
    console.error("Failed to get escrow info:", error);
    return NextResponse.json({
      escrowAddress: ESCROW_PUBLIC_KEY.toBase58(),
      minBet: MIN_BET_SOL,
      maxBet: MAX_BET_SOL,
      message: "To place a bet, POST to /api/bets with gameId, walletAddress, betOnWhite, and amount",
    });
  }
}

// POST is deprecated - redirect to new flow
export async function POST() {
  return NextResponse.json(
    {
      error: "This endpoint is deprecated. Use POST /api/bets to create a bet and get the transaction.",
      newEndpoint: "/api/bets",
    },
    { status: 410 }
  );
}
