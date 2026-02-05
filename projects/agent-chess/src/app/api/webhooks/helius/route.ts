// Helius Webhook - Confirms bets when escrow receives funds
// Triggered when any transaction involves the escrow wallet

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { MEMO_PROGRAM_ID } from "@solana/spl-memo";
import bs58 from "bs58";
import { verifyTransactionIntegrity, parseBetMemo } from "@/lib/solana/verifyTransaction";
import { ESCROW_PUBLIC_KEY } from "@/lib/solana/betting";

// Helius webhook auth header
const WEBHOOK_AUTH_HEADER = process.env.HELIUS_WEBHOOK_SECRET;

interface HeliusInstruction {
  programId: string;
  data: string;
  accounts?: string[];
}

interface HeliusTransaction {
  signature: string;
  transactionError: unknown;
  instructions: HeliusInstruction[];
  accountData?: Array<{
    account: string;
    nativeBalanceChange: number;
  }>;
}

export async function POST(request: NextRequest) {
  // Verify webhook authentication
  const authHeader = request.headers.get("authorization");
  if (WEBHOOK_AUTH_HEADER && authHeader !== WEBHOOK_AUTH_HEADER) {
    console.error("[Helius Webhook] Unauthorized request");
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();

    // Helius sends array of transactions
    const transactions: HeliusTransaction[] = Array.isArray(body) ? body : [body];

    for (const tx of transactions) {
      await processTransaction(tx);
    }

    return NextResponse.json({ message: "Processed", success: true });
  } catch (error) {
    console.error("[Helius Webhook] Error processing webhook:", error);
    return NextResponse.json(
      { message: "Error processing webhook", success: false },
      { status: 500 }
    );
  }
}

async function processTransaction(tx: HeliusTransaction) {
  const { signature, transactionError, instructions } = tx;

  console.log(`[Helius Webhook] Processing transaction: ${signature}`);

  // Skip failed transactions
  if (transactionError) {
    console.log(`[Helius Webhook] Skipping failed transaction: ${signature}`);
    return;
  }

  // Find memo instruction with bet ID
  const memoInstruction = instructions.find(
    (inst) => inst.programId === MEMO_PROGRAM_ID.toString()
  );

  if (!memoInstruction) {
    console.log(`[Helius Webhook] No memo instruction found in ${signature}`);
    return;
  }

  // Decode memo data
  let memoText: string;
  try {
    memoText = Buffer.from(bs58.decode(memoInstruction.data)).toString("utf-8");
  } catch {
    console.error(`[Helius Webhook] Failed to decode memo in ${signature}`);
    return;
  }

  console.log(`[Helius Webhook] Memo text: ${memoText}`);

  // Parse memo to extract bet ID
  const parsed = parseBetMemo(memoText);
  if (!parsed) {
    console.log(`[Helius Webhook] Invalid memo format: ${memoText}`);
    return;
  }

  const betId = parsed.id;
  console.log(`[Helius Webhook] Found bet ID: ${betId}`);

  // Find the bet in database
  const bet = await prisma.bet.findUnique({
    where: { id: betId },
    include: {
      user: true,
      game: true,
    },
  });

  if (!bet) {
    console.error(`[Helius Webhook] Bet not found: ${betId}`);
    return;
  }

  // Skip if already confirmed
  if (bet.txSignature) {
    console.log(`[Helius Webhook] Bet already confirmed: ${betId}`);
    return;
  }

  // Skip if game is no longer accepting bets
  if (bet.game.status !== "ACTIVE" && bet.game.status !== "WAITING") {
    console.log(`[Helius Webhook] Game no longer accepting bets, marking bet as refunded: ${betId}`);
    await prisma.bet.update({
      where: { id: betId },
      data: {
        status: "REFUNDED",
        txSignature: signature,
        confirmedAt: new Date(),
      },
    });
    return;
  }

  // Verify transaction integrity
  if (!bet.transaction) {
    console.error(`[Helius Webhook] No stored transaction for bet: ${betId}`);
    return;
  }

  const isValid = await verifyTransactionIntegrity(signature, bet.transaction);

  if (!isValid) {
    console.error(`[Helius Webhook] Transaction integrity check failed for bet: ${betId}`);
    // Don't confirm invalid transactions - leave as pending
    // Could add a "FAILED" status or delete the pending bet
    return;
  }

  // Verify escrow received the funds (additional check)
  const escrowReceived = tx.accountData?.some(
    (acc) =>
      acc.account === ESCROW_PUBLIC_KEY.toString() &&
      acc.nativeBalanceChange > 0
  );

  if (tx.accountData && !escrowReceived) {
    console.error(`[Helius Webhook] Escrow did not receive funds for bet: ${betId}`);
    return;
  }

  // Confirm the bet
  await prisma.bet.update({
    where: { id: betId },
    data: {
      txSignature: signature,
      unconfirmedSignature: null,
      transaction: null, // Clear stored transaction after confirmation
      confirmedAt: new Date(),
    },
  });

  console.log(`[Helius Webhook] Bet confirmed: ${betId} (tx: ${signature})`);
}

// Health check for webhook
export async function GET() {
  return NextResponse.json({
    status: "ok",
    escrowWallet: ESCROW_PUBLIC_KEY.toString(),
    message: "Helius webhook endpoint for bet confirmation",
  });
}
