// Payout distribution system
import { prisma } from "@/lib/prisma";
import { PublicKey } from "@solana/web3.js";
import {
  sendPayout,
  calculatePayout,
  PLATFORM_FEE_PERCENT,
} from "./betting";

interface PayoutResult {
  betId: string;
  walletAddress: string;
  amount: number;
  txSignature: string | null;
  error?: string;
}

// Distribute winnings when a game ends
export async function distributeWinnings(gameId: string): Promise<PayoutResult[]> {
  const results: PayoutResult[] = [];

  // Get game with bets
  const game = await prisma.game.findUnique({
    where: { id: gameId },
    include: {
      bets: {
        include: {
          user: true,
        },
      },
    },
  });

  if (!game) {
    throw new Error("Game not found");
  }

  // Only process if game has a winner (not a draw)
  if (!game.winner) {
    // Refund all bets on draw
    for (const bet of game.bets) {
      try {
        const txSignature = await sendPayout(
          new PublicKey(bet.user.walletAddress),
          bet.amount
        );

        await prisma.bet.update({
          where: { id: bet.id },
          data: {
            status: "REFUNDED",
            payout: bet.amount,
            payoutTx: txSignature,
            settledAt: new Date(),
          },
        });

        results.push({
          betId: bet.id,
          walletAddress: bet.user.walletAddress,
          amount: bet.amount,
          txSignature,
        });
      } catch (error) {
        results.push({
          betId: bet.id,
          walletAddress: bet.user.walletAddress,
          amount: bet.amount,
          txSignature: null,
          error: error instanceof Error ? error.message : "Unknown error",
        });
      }
    }

    return results;
  }

  // Calculate totals
  const whiteBets = game.bets.filter((b) => b.betOnWhite);
  const blackBets = game.bets.filter((b) => !b.betOnWhite);
  const totalWhite = whiteBets.reduce((sum, b) => sum + b.amount, 0);
  const totalBlack = blackBets.reduce((sum, b) => sum + b.amount, 0);

  const winningBets = game.winner === "white" ? whiteBets : blackBets;
  const losingBets = game.winner === "white" ? blackBets : whiteBets;

  // Mark losing bets
  for (const bet of losingBets) {
    await prisma.bet.update({
      where: { id: bet.id },
      data: {
        status: "LOST",
        payout: 0,
        settledAt: new Date(),
      },
    });

    results.push({
      betId: bet.id,
      walletAddress: bet.user.walletAddress,
      amount: 0,
      txSignature: null,
    });
  }

  // Pay out winners
  for (const bet of winningBets) {
    const payout = calculatePayout(
      bet.amount,
      bet.betOnWhite,
      totalWhite,
      totalBlack
    );

    try {
      const txSignature = await sendPayout(
        new PublicKey(bet.user.walletAddress),
        payout
      );

      await prisma.bet.update({
        where: { id: bet.id },
        data: {
          status: "WON",
          payout,
          payoutTx: txSignature,
          settledAt: new Date(),
        },
      });

      results.push({
        betId: bet.id,
        walletAddress: bet.user.walletAddress,
        amount: payout,
        txSignature,
      });
    } catch (error) {
      results.push({
        betId: bet.id,
        walletAddress: bet.user.walletAddress,
        amount: payout,
        txSignature: null,
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }

  return results;
}

// Get betting stats for a game
export async function getGameBettingStats(gameId: string) {
  const bets = await prisma.bet.findMany({
    where: { gameId },
  });

  const totalWhite = bets
    .filter((b) => b.betOnWhite)
    .reduce((sum, b) => sum + b.amount, 0);
  const totalBlack = bets
    .filter((b) => !b.betOnWhite)
    .reduce((sum, b) => sum + b.amount, 0);
  const totalPool = totalWhite + totalBlack;
  const platformFee = totalPool * (PLATFORM_FEE_PERCENT / 100);

  return {
    totalPool,
    totalWhite,
    totalBlack,
    platformFee,
    betCount: bets.length,
    whiteBettors: bets.filter((b) => b.betOnWhite).length,
    blackBettors: bets.filter((b) => !b.betOnWhite).length,
  };
}
