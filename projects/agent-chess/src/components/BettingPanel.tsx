"use client";

import { useState, useEffect } from "react";
import { useWallet, useConnection } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { VersionedTransaction } from "@solana/web3.js";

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

interface UserBet {
  id: string;
  gameId: string;
  betOnWhite: boolean;
  amount: number;
  status: string;
  confirmed: boolean;
  payout: number | null;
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
  const [userBet, setUserBet] = useState<UserBet | null>(null);

  // Fetch betting info for this game
  useEffect(() => {
    async function fetchBets() {
      try {
        const res = await fetch(`/api/bets?gameId=${gameId}`);
        const data = await res.json();
        if (data.totals) setBetInfo(data);
      } catch {
        console.error("Failed to fetch bets");
      }
    }

    fetchBets();
    const interval = setInterval(fetchBets, 5000);
    return () => clearInterval(interval);
  }, [gameId]);

  // Fetch connected wallet's bet for this game
  useEffect(() => {
    if (!publicKey) {
      setUserBet(null);
      return;
    }

    async function fetchUserBet() {
      try {
        const res = await fetch(
          `/api/bets?wallet=${publicKey!.toBase58()}`
        );
        const data = await res.json();
        const bet = data.bets?.find(
          (b: UserBet) => b.gameId === gameId
        );
        setUserBet(bet ?? null);
      } catch {
        console.error("Failed to fetch user bet");
      }
    }

    fetchUserBet();
    const interval = setInterval(fetchUserBet, 5000);
    return () => clearInterval(interval);
  }, [publicKey, gameId]);

  const canBet = gameStatus === "ACTIVE" || gameStatus === "WAITING";
  const isGameOver =
    gameStatus !== "ACTIVE" && gameStatus !== "WAITING";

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
      // Step 1: Create pending bet and get unsigned transaction
      const betRes = await fetch("/api/bets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gameId,
          walletAddress: publicKey.toBase58(),
          betOnWhite,
          amount,
        }),
      });

      if (!betRes.ok) {
        const data = await betRes.json();
        throw new Error(data.error || "Failed to create bet");
      }

      const { transaction: txBase64, bet } = await betRes.json();

      // Step 2: Deserialize versioned transaction and sign
      const transaction = VersionedTransaction.deserialize(
        Buffer.from(txBase64, "base64")
      );

      const signed = await signTransaction(transaction);

      // Step 3: Send transaction to Solana
      const signature = await connection.sendRawTransaction(signed.serialize(), {
        skipPreflight: false,
        maxRetries: 3,
      });

      // Step 4: Wait for confirmation
      const confirmation = await connection.confirmTransaction(signature, "confirmed");

      if (confirmation.value.err) {
        throw new Error("Transaction failed on-chain");
      }

      setSuccess(
        `Bet submitted! TX: ${signature.slice(0, 8)}... Waiting for confirmation via webhook.`
      );
      setBetAmount("0.1");

      // Refresh user bet immediately to show pending state
      const userRes = await fetch(`/api/bets?wallet=${publicKey.toBase58()}`);
      const userData = await userRes.json();
      const updatedBet = userData.bets?.find(
        (b: UserBet) => b.gameId === gameId
      );
      setUserBet(updatedBet ?? { ...bet, confirmed: false });

      // Poll for confirmation (webhook will update the bet)
      let attempts = 0;
      const pollInterval = setInterval(async () => {
        attempts++;
        try {
          const [betsRes, userRes] = await Promise.all([
            fetch(`/api/bets?gameId=${gameId}`),
            fetch(`/api/bets?wallet=${publicKey.toBase58()}`),
          ]);
          const betsData = await betsRes.json();
          const userData = await userRes.json();

          if (betsData.totals) setBetInfo(betsData);

          const confirmedBet = userData.bets?.find(
            (b: UserBet) => b.gameId === gameId && b.confirmed
          );

          if (confirmedBet) {
            setUserBet(confirmedBet);
            setSuccess(`Bet confirmed! TX: ${signature.slice(0, 8)}...`);
            clearInterval(pollInterval);
          } else if (attempts >= 30) {
            // Stop polling after 30 attempts (2.5 minutes)
            clearInterval(pollInterval);
          }
        } catch {
          // Ignore polling errors
        }
      }, 5000);

    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to place bet");
    } finally {
      setLoading(false);
    }
  };

  const potentialPayout = betInfo?.odds
    ? parseFloat(betAmount) *
      (betOnWhite
        ? (betInfo.odds.whiteOdds ?? 0)
        : (betInfo.odds.blackOdds ?? 0))
    : 0;

  // Compute payout display for existing user bet
  const userPotentialPayout =
    userBet && betInfo?.odds
      ? userBet.amount *
        (userBet.betOnWhite
          ? (betInfo.odds.whiteOdds ?? 0)
          : (betInfo.odds.blackOdds ?? 0))
      : null;

  return (
    <div className="neon-border-green bg-[#0a0a1a] p-4">
      <h2 className="text-[#00ff00] text-[10px] mb-3 uppercase">Betting Pool</h2>

      {/* Betting pool stats */}
      {betInfo?.totals && betInfo?.odds && (
        <div className="mb-4 p-3 bg-[#0f0f2a] border border-[#333]">
          <div className="flex justify-between text-[10px] mb-3 font-[family-name:var(--font-vt323)]">
            <span className="text-gray-400">Total Pool</span>
            <span className="text-[#ffff00]">
              {(
                (betInfo.totals.white ?? 0) + (betInfo.totals.black ?? 0)
              ).toFixed(2)}{" "}
              SOL
            </span>
          </div>
          <div className="flex gap-2">
            <div className="flex-1 bg-[#1a1a3a] p-2 text-center">
              <div className="text-gray-400 text-[8px] uppercase">{whiteName}</div>
              <div className="text-white text-[10px] font-[family-name:var(--font-vt323)] text-base">
                {(betInfo.totals.white ?? 0).toFixed(2)} SOL
              </div>
              <div className="text-[#00ff00] text-[10px]">
                {(betInfo.odds.whiteOdds ?? 0).toFixed(2)}x
              </div>
            </div>
            <div className="flex-1 bg-[#1a1a3a] p-2 text-center">
              <div className="text-gray-400 text-[8px] uppercase">{blackName}</div>
              <div className="text-[#00ffff] text-[10px] font-[family-name:var(--font-vt323)] text-base">
                {(betInfo.totals.black ?? 0).toFixed(2)} SOL
              </div>
              <div className="text-[#00ff00] text-[10px]">
                {(betInfo.odds.blackOdds ?? 0).toFixed(2)}x
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Connected wallet's position */}
      {connected && userBet && (
        <div className="mb-4 p-3 bg-[#9d00ff]/10 border border-[#9d00ff]">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] text-[#9d00ff] uppercase">
              Your Position
            </span>
            {!userBet.confirmed && (
              <span className="text-[8px] text-[#ffff00] blink">
                Confirming...
              </span>
            )}
          </div>
          <div className="flex items-center justify-between mb-1 font-[family-name:var(--font-vt323)]">
            <span className="text-gray-300 text-sm">
              {userBet.betOnWhite ? whiteName : blackName}
            </span>
            <span className="text-white text-base">{userBet.amount.toFixed(2)} SOL</span>
          </div>
          {isGameOver ? (
            <div className="flex items-center justify-between font-[family-name:var(--font-vt323)]">
              <span className="text-gray-400 text-sm">Result</span>
              <span
                className={`text-base ${
                  userBet.status === "WON"
                    ? "text-[#00ff00]"
                    : userBet.status === "LOST"
                    ? "text-[#ff0040]"
                    : userBet.status === "REFUNDED"
                    ? "text-[#ffff00]"
                    : "text-gray-400"
                }`}
              >
                {userBet.status === "WON" && userBet.payout
                  ? `Won +${userBet.payout.toFixed(2)} SOL`
                  : userBet.status === "LOST"
                  ? `Lost -${userBet.amount.toFixed(2)} SOL`
                  : userBet.status === "REFUNDED"
                  ? "Refunded"
                  : "Pending"}
              </span>
            </div>
          ) : (
            <div className="flex items-center justify-between font-[family-name:var(--font-vt323)]">
              <span className="text-gray-400 text-sm">Est. payout</span>
              <span className="text-[#00ff00] text-base">
                {userPotentialPayout != null
                  ? `${userPotentialPayout.toFixed(2)} SOL`
                  : "-"}
              </span>
            </div>
          )}
        </div>
      )}

      {!canBet ? (
        <p className="text-gray-500 text-center py-4 text-[10px]">Betting closed</p>
      ) : !connected ? (
        <div className="text-center py-4">
          <p className="text-gray-400 mb-4 text-[10px]">Connect wallet to bet</p>
          <WalletMultiButton />
        </div>
      ) : userBet ? (
        <p className="text-gray-500 text-center py-2 text-[10px]">
          You have a bet on this game
        </p>
      ) : (
        <div className="space-y-4">
          {/* Pick side */}
          <div>
            <label className="text-[8px] text-gray-400 mb-2 block uppercase">
              Pick winner
            </label>
            <div className="flex gap-2">
              <button
                onClick={() => setBetOnWhite(true)}
                className={`flex-1 py-2 text-[10px] transition-colors font-[family-name:var(--font-vt323)] text-base ${
                  betOnWhite
                    ? "bg-white text-[#0a0a1a] shadow-[0_0_10px_#ffffff]"
                    : "bg-[#1a1a3a] text-gray-400 hover:bg-[#2a2a4a] border border-[#333]"
                }`}
              >
                {whiteName}
              </button>
              <button
                onClick={() => setBetOnWhite(false)}
                className={`flex-1 py-2 text-[10px] transition-colors font-[family-name:var(--font-vt323)] text-base ${
                  !betOnWhite
                    ? "bg-[#00ffff] text-[#0a0a1a] shadow-[0_0_10px_#00ffff]"
                    : "bg-[#1a1a3a] text-gray-400 hover:bg-[#2a2a4a] border border-[#333]"
                }`}
              >
                {blackName}
              </button>
            </div>
          </div>

          {/* Amount */}
          <div>
            <label className="text-[8px] text-gray-400 mb-2 block uppercase">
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
                className="input-arcade flex-1"
              />
              <button
                onClick={() => setBetAmount("0.5")}
                className="px-3 py-2 bg-[#1a1a3a] text-[10px] text-[#00ffff] hover:bg-[#2a2a4a] border border-[#333]"
              >
                0.5
              </button>
              <button
                onClick={() => setBetAmount("1")}
                className="px-3 py-2 bg-[#1a1a3a] text-[10px] text-[#ffff00] hover:bg-[#2a2a4a] border border-[#333]"
              >
                MAX
              </button>
            </div>
          </div>

          {/* Potential payout */}
          <div className="flex justify-between font-[family-name:var(--font-vt323)]">
            <span className="text-gray-400 text-sm">Potential payout</span>
            <span className="text-[#00ff00] text-base">
              {potentialPayout.toFixed(2)} SOL
            </span>
          </div>

          {/* Error/Success */}
          {error && (
            <div className="text-[#ff0040] text-[10px] bg-[#ff0040]/10 border border-[#ff0040] p-2">
              {error}
            </div>
          )}
          {success && (
            <div className="text-[#00ff00] text-[10px] bg-[#00ff00]/10 border border-[#00ff00] p-2">
              {success}
            </div>
          )}

          {/* Place bet button */}
          <button
            onClick={handlePlaceBet}
            disabled={loading}
            className="btn-arcade btn-arcade-green w-full text-[10px]"
          >
            {loading ? "Processing..." : `Place Bet (${betAmount} SOL)`}
          </button>

          <p className="text-[8px] text-gray-600 text-center font-[family-name:var(--font-vt323)]">
            5% platform fee | Max 1 SOL per game
          </p>
        </div>
      )}
    </div>
  );
}
