// Create escrow transaction for betting
import { NextRequest, NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import {
  createBetTransaction,
  ESCROW_PUBLIC_KEY,
  MAX_BET_SOL,
  MIN_BET_SOL,
} from "@/lib/solana/betting";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { walletAddress, amount } = body;

    if (!walletAddress || !amount) {
      return NextResponse.json(
        { error: "Missing walletAddress or amount" },
        { status: 400 }
      );
    }

    // Validate amount
    if (amount < MIN_BET_SOL || amount > MAX_BET_SOL) {
      return NextResponse.json(
        { error: `Amount must be between ${MIN_BET_SOL} and ${MAX_BET_SOL} SOL` },
        { status: 400 }
      );
    }

    // Validate wallet
    let userPublicKey: PublicKey;
    try {
      userPublicKey = new PublicKey(walletAddress);
    } catch {
      return NextResponse.json(
        { error: "Invalid wallet address" },
        { status: 400 }
      );
    }

    // Create transaction
    const transaction = await createBetTransaction(userPublicKey, amount);

    // Serialize for client
    const serialized = transaction
      .serialize({ requireAllSignatures: false })
      .toString("base64");

    return NextResponse.json({
      transaction: serialized,
      escrowAddress: ESCROW_PUBLIC_KEY.toBase58(),
    });
  } catch (error) {
    console.error("Failed to create escrow transaction:", error);
    return NextResponse.json(
      { error: "Failed to create transaction" },
      { status: 500 }
    );
  }
}

// GET - Get escrow info
export async function GET() {
  return NextResponse.json({
    escrowAddress: ESCROW_PUBLIC_KEY.toBase58(),
    minBet: MIN_BET_SOL,
    maxBet: MAX_BET_SOL,
  });
}
