// Solana Betting - Secure escrow with Helius webhook verification
// Uses memo instruction to link on-chain transactions to database records

import {
  Connection,
  PublicKey,
  Transaction,
  VersionedTransaction,
  TransactionMessage,
  SystemProgram,
  LAMPORTS_PER_SOL,
  Keypair,
} from "@solana/web3.js";
import { createMemoInstruction } from "@solana/spl-memo";

// Platform constants
export const PLATFORM_FEE_PERCENT = 5; // 5% platform fee
export const MAX_BET_SOL = 1; // Max 1 SOL per bet
export const MIN_BET_SOL = 0.01; // Min 0.01 SOL

// Escrow wallet (in production, this would be a PDA)
// For hackathon: using a simple keypair stored server-side
const ESCROW_WALLET = process.env.ESCROW_PRIVATE_KEY
  ? Keypair.fromSecretKey(
      Uint8Array.from(JSON.parse(process.env.ESCROW_PRIVATE_KEY))
    )
  : Keypair.generate();

export const ESCROW_PUBLIC_KEY = ESCROW_WALLET.publicKey;

// Get connection
export function getConnection(): Connection {
  const rpc =
    process.env.NEXT_PUBLIC_SOLANA_RPC || "https://api.devnet.solana.com";
  return new Connection(rpc, "confirmed");
}

// Create bet transaction with memo (user -> escrow)
// The memo contains the betId for webhook verification
export async function createBetTransaction(
  userPublicKey: PublicKey,
  amountSol: number,
  betId: string
): Promise<VersionedTransaction> {
  if (amountSol < MIN_BET_SOL || amountSol > MAX_BET_SOL) {
    throw new Error(`Bet must be between ${MIN_BET_SOL} and ${MAX_BET_SOL} SOL`);
  }

  const connection = getConnection();
  const lamports = Math.floor(amountSol * LAMPORTS_PER_SOL);

  // Create transfer instruction
  const transferIx = SystemProgram.transfer({
    fromPubkey: userPublicKey,
    toPubkey: ESCROW_PUBLIC_KEY,
    lamports,
  });

  // Create memo instruction with betId for webhook verification
  const memoIx = createMemoInstruction(`bet:${betId}`, [userPublicKey]);

  const { blockhash } = await connection.getLatestBlockhash();

  // Build versioned transaction
  const message = new TransactionMessage({
    payerKey: userPublicKey,
    recentBlockhash: blockhash,
    instructions: [transferIx, memoIx],
  }).compileToV0Message();

  return new VersionedTransaction(message);
}

// Legacy transaction creator (for backwards compatibility)
export async function createBetTransactionLegacy(
  userPublicKey: PublicKey,
  amountSol: number
): Promise<Transaction> {
  if (amountSol < MIN_BET_SOL || amountSol > MAX_BET_SOL) {
    throw new Error(`Bet must be between ${MIN_BET_SOL} and ${MAX_BET_SOL} SOL`);
  }

  const connection = getConnection();
  const lamports = Math.floor(amountSol * LAMPORTS_PER_SOL);

  const transaction = new Transaction().add(
    SystemProgram.transfer({
      fromPubkey: userPublicKey,
      toPubkey: ESCROW_PUBLIC_KEY,
      lamports,
    })
  );

  const { blockhash } = await connection.getLatestBlockhash();
  transaction.recentBlockhash = blockhash;
  transaction.feePayer = userPublicKey;

  return transaction;
}

// Verify bet transaction was confirmed
export async function verifyBetTransaction(
  signature: string,
  expectedAmount: number,
  expectedSender: PublicKey
): Promise<boolean> {
  const connection = getConnection();

  try {
    const tx = await connection.getTransaction(signature, {
      maxSupportedTransactionVersion: 0,
    });

    if (!tx || !tx.meta) return false;

    // Check it was successful
    if (tx.meta.err) return false;

    // Verify the transfer (simplified check)
    const preBalance = tx.meta.preBalances[0];
    const postBalance = tx.meta.postBalances[0];
    const transferred = preBalance - postBalance;
    const expectedLamports = Math.floor(expectedAmount * LAMPORTS_PER_SOL);

    // Allow for transaction fees
    return transferred >= expectedLamports;
  } catch {
    return false;
  }
}

// Calculate odds based on bet distribution
export function calculateOdds(
  totalWhiteBets: number,
  totalBlackBets: number
): { whiteOdds: number; blackOdds: number } {
  const total = totalWhiteBets + totalBlackBets;

  if (total === 0) {
    return { whiteOdds: 2.0, blackOdds: 2.0 }; // Even odds if no bets
  }

  // Odds = total pool / side's pool (minus platform fee)
  const poolAfterFee = total * (1 - PLATFORM_FEE_PERCENT / 100);

  const whiteOdds =
    totalWhiteBets > 0 ? poolAfterFee / totalWhiteBets : 0;
  const blackOdds =
    totalBlackBets > 0 ? poolAfterFee / totalBlackBets : 0;

  return {
    whiteOdds: Math.round(whiteOdds * 100) / 100,
    blackOdds: Math.round(blackOdds * 100) / 100,
  };
}

// Calculate payout for a winning bet
export function calculatePayout(
  betAmount: number,
  betOnWhite: boolean,
  totalWhiteBets: number,
  totalBlackBets: number
): number {
  const { whiteOdds, blackOdds } = calculateOdds(totalWhiteBets, totalBlackBets);
  const odds = betOnWhite ? whiteOdds : blackOdds;
  return Math.floor(betAmount * odds * 100) / 100;
}

// Create payout transaction (escrow -> winner)
export async function createPayoutTransaction(
  winnerPublicKey: PublicKey,
  amountSol: number
): Promise<{ transaction: Transaction; escrowKeypair: Keypair }> {
  const connection = getConnection();
  const lamports = Math.floor(amountSol * LAMPORTS_PER_SOL);

  const transaction = new Transaction().add(
    SystemProgram.transfer({
      fromPubkey: ESCROW_PUBLIC_KEY,
      toPubkey: winnerPublicKey,
      lamports,
    })
  );

  const { blockhash } = await connection.getLatestBlockhash();
  transaction.recentBlockhash = blockhash;
  transaction.feePayer = ESCROW_PUBLIC_KEY;

  return { transaction, escrowKeypair: ESCROW_WALLET };
}

// Send payout (server-side only)
export async function sendPayout(
  winnerPublicKey: PublicKey,
  amountSol: number
): Promise<string> {
  const connection = getConnection();
  const { transaction, escrowKeypair } = await createPayoutTransaction(
    winnerPublicKey,
    amountSol
  );

  transaction.sign(escrowKeypair);
  const signature = await connection.sendRawTransaction(transaction.serialize());
  await connection.confirmTransaction(signature);

  return signature;
}

// Get escrow balance
export async function getEscrowBalance(): Promise<number> {
  const connection = getConnection();
  const balance = await connection.getBalance(ESCROW_PUBLIC_KEY);
  return balance / LAMPORTS_PER_SOL;
}
