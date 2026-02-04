"use client";

import { useState, useEffect } from "react";
import { useWallet, useConnection } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { PublicKey, Transaction } from "@solana/web3.js";

interface BettingPanelProps {
  gameId: string;
  gameStatus: string;
  whiteName: string;
  blackName: string;
}

interface BetInfo {
  totals: { white: number; black: number };
  odds: { whiteOdds: number; blackOdds: number };
  count: number;
}

export default function BettingPanel({
  gameId,
  gameStatus,
  whiteName,
  blackName,
}: BettingPanelProps) {
  const { publicKey, signTransaction, connected } = useWallet();
  const { connection } = useConnection();

  const [betAmount, setBetAmount] = useState("0.1");
  const [betOnWhite, setBetOnWhite] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [betInfo, setBetInfo] = useState<BetInfo | null>(null);

  // Fetch betting info
  useEffect(() => {
    async function fetchBets() {
      try {
        const res = await fetch(`/api/bets?gameId=${gameId}`);
        const data = await res.json();
        setBetInfo(data);
      } catch {
        console.error("Failed to fetch bets");
      }
    }

    fetchBets();
    const interval = setInterval(fetchBets, 5000);
    return () => clearInterval(interval);
  }, [gameId]);

  const canBet = gameStatus === "ACTIVE" || gameStatus === "WAITING";

  const handlePlaceBet = async () => {
    if (!publicKey || !signTransaction) {
      setError("Please connect your wallet");
      return;
    }

    const amount = parseFloat(betAmount);
    if (isNaN(amount) || amount < 0.01 || amount > 1) {
      setError("Bet must be between 0.01 and 1 SOL");
      return;
    }

    setLoading(true);
    setError(null);
    setSuccess(null);

    try {
      // Create transaction to escrow
      const escrowRes = await fetch("/api/bets/escrow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          walletAddress: publicKey.toBase58(),
          amount,
        }),
      });

      if (!escrowRes.ok) {
        throw new Error("Failed to create transaction");
      }

      const { transaction: txBase64, escrowAddress } = await escrowRes.json();

      // Deserialize and sign transaction
      const transaction = Transaction.from(Buffer.from(txBase64, "base64"));
      const { blockhash } = await connection.getLatestBlockhash();
      transaction.recentBlockhash = blockhash;
      transaction.feePayer = publicKey;

      const signed = await signTransaction(transaction);
      const signature = await connection.sendRawTransaction(signed.serialize());
      await connection.confirmTransaction(signature);

      // Record the bet
      const betRes = await fetch("/api/bets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gameId,
          walletAddress: publicKey.toBase58(),
          betOnWhite,
          amount,
          txSignature: signature,
        }),
      });

      if (!betRes.ok) {
        const data = await betRes.json();
        throw new Error(data.error || "Failed to record bet");
      }

      setSuccess(`Bet placed! TX: ${signature.slice(0, 8)}...`);
      setBetAmount("0.1");

      // Refresh bet info
      const res = await fetch(`/api/bets?gameId=${gameId}`);
      const data = await res.json();
      setBetInfo(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to place bet");
    } finally {
      setLoading(false);
    }
  };

  const potentialPayout = betInfo
    ? parseFloat(betAmount) *
      (betOnWhite ? betInfo.odds.whiteOdds : betInfo.odds.blackOdds)
    : 0;

  return (
    <div className="bg-gray-800 rounded-lg p-4">
      <h2 className="text-lg font-bold mb-3">💰 Betting</h2>

      {/* Betting pool stats */}
      {betInfo && (
        <div className="mb-4 p-3 bg-gray-900 rounded-lg">
          <div className="flex justify-between text-sm mb-2">
            <span className="text-gray-400">Total Pool</span>
            <span className="font-bold">
              {(betInfo.totals.white + betInfo.totals.black).toFixed(2)} SOL
            </span>
          </div>
          <div className="flex gap-2 text-sm">
            <div className="flex-1 bg-gray-800 rounded p-2 text-center">
              <div className="text-gray-400">♔ {whiteName}</div>
              <div className="font-bold">{betInfo.totals.white.toFixed(2)} SOL</div>
              <div className="text-green-400 text-xs">
                {betInfo.odds.whiteOdds.toFixed(2)}x
              </div>
            </div>
            <div className="flex-1 bg-gray-800 rounded p-2 text-center">
              <div className="text-gray-400">♚ {blackName}</div>
              <div className="font-bold">{betInfo.totals.black.toFixed(2)} SOL</div>
              <div className="text-green-400 text-xs">
                {betInfo.odds.blackOdds.toFixed(2)}x
              </div>
            </div>
          </div>
        </div>
      )}

      {!canBet ? (
        <p className="text-gray-500 text-center py-4">Betting closed</p>
      ) : !connected ? (
        <div className="text-center py-4">
          <p className="text-gray-400 mb-4">Connect wallet to place bets</p>
          <WalletMultiButton className="!bg-purple-600 hover:!bg-purple-700" />
        </div>
      ) : (
        <div className="space-y-4">
          {/* Pick side */}
          <div>
            <label className="text-sm text-gray-400 mb-2 block">Pick winner</label>
            <div className="flex gap-2">
              <button
                onClick={() => setBetOnWhite(true)}
                className={`flex-1 py-2 rounded-lg font-medium transition-colors ${
                  betOnWhite
                    ? "bg-white text-gray-900"
                    : "bg-gray-700 text-gray-400 hover:bg-gray-600"
                }`}
              >
                ♔ {whiteName}
              </button>
              <button
                onClick={() => setBetOnWhite(false)}
                className={`flex-1 py-2 rounded-lg font-medium transition-colors ${
                  !betOnWhite
                    ? "bg-gray-900 text-white border border-white"
                    : "bg-gray-700 text-gray-400 hover:bg-gray-600"
                }`}
              >
                ♚ {blackName}
              </button>
            </div>
          </div>

          {/* Amount */}
          <div>
            <label className="text-sm text-gray-400 mb-2 block">
              Amount (0.01 - 1 SOL)
            </label>
            <div className="flex gap-2">
              <input
                type="number"
                value={betAmount}
                onChange={(e) => setBetAmount(e.target.value)}
                min="0.01"
                max="1"
                step="0.01"
                className="flex-1 bg-gray-700 rounded-lg px-3 py-2 text-white"
              />
              <button
                onClick={() => setBetAmount("0.5")}
                className="px-3 py-2 bg-gray-700 rounded-lg text-sm hover:bg-gray-600"
              >
                0.5
              </button>
              <button
                onClick={() => setBetAmount("1")}
                className="px-3 py-2 bg-gray-700 rounded-lg text-sm hover:bg-gray-600"
              >
                MAX
              </button>
            </div>
          </div>

          {/* Potential payout */}
          <div className="flex justify-between text-sm">
            <span className="text-gray-400">Potential payout</span>
            <span className="text-green-400 font-bold">
              {potentialPayout.toFixed(2)} SOL
            </span>
          </div>

          {/* Error/Success */}
          {error && (
            <div className="text-red-400 text-sm bg-red-900/20 p-2 rounded">
              {error}
            </div>
          )}
          {success && (
            <div className="text-green-400 text-sm bg-green-900/20 p-2 rounded">
              {success}
            </div>
          )}

          {/* Place bet button */}
          <button
            onClick={handlePlaceBet}
            disabled={loading}
            className="w-full bg-purple-600 hover:bg-purple-700 disabled:bg-gray-600 py-3 rounded-lg font-bold transition-colors"
          >
            {loading ? "Processing..." : `Place Bet (${betAmount} SOL)`}
          </button>

          <p className="text-xs text-gray-500 text-center">
            5% platform fee • Max 1 SOL per game
          </p>
        </div>
      )}
    </div>
  );
}
