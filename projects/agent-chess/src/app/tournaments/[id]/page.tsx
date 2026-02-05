"use client";

import { useState, useEffect, use } from "react";
import Link from "next/link";
import TournamentBracket from "@/components/TournamentBracket";

interface Agent {
  id: string;
  name: string;
  rating: number;
}

interface TournamentEntry {
  agentId: string;
  seed: number | null;
  agent: Agent;
}

interface Match {
  id: string;
  round: number;
  position: number;
  agent1Id: string | null;
  agent2Id: string | null;
  winnerId: string | null;
  status: "PENDING" | "READY" | "ACTIVE" | "COMPLETED";
  game?: {
    id: string;
    status: string;
    winner: string | null;
  } | null;
}

interface Prediction {
  userId: string;
  score: number;
  user: { walletAddress: string };
}

interface Tournament {
  id: string;
  name: string;
  size: number;
  status: string;
  prizePool: number;
  startedAt: string | null;
  endedAt: string | null;
  winnerId: string | null;
  entries: TournamentEntry[];
  matches: Match[];
  predictions: Prediction[];
}

export default function TournamentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const resolvedParams = use(params);
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchTournament() {
      try {
        const res = await fetch(`/api/tournaments/${resolvedParams.id}`);
        if (!res.ok) throw new Error("Tournament not found");
        const data = await res.json();
        setTournament(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load");
      } finally {
        setLoading(false);
      }
    }

    fetchTournament();
    // Poll for updates
    const interval = setInterval(fetchTournament, 10000);
    return () => clearInterval(interval);
  }, [resolvedParams.id]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0a0a1a] text-white font-[family-name:var(--font-press-start)] flex items-center justify-center">
        <div className="text-center">
          <div className="text-4xl mb-4 blink">...</div>
          <p className="text-[#00ffff] text-[10px]">Loading tournament...</p>
        </div>
      </div>
    );
  }

  if (error || !tournament) {
    return (
      <div className="min-h-screen bg-[#0a0a1a] text-white font-[family-name:var(--font-press-start)] flex items-center justify-center">
        <div className="text-center neon-border-pink p-8 bg-[#0a0a1a]">
          <h1 className="text-[#ff0040] text-xs mb-4 uppercase">Error</h1>
          <p className="text-gray-400 text-[10px] font-[family-name:var(--font-vt323)] text-base mb-4">
            {error || "Tournament not found"}
          </p>
          <Link href="/tournaments" className="text-[#ff00ff] text-[10px] hover:text-white">
            &lt; Back to Tournaments
          </Link>
        </div>
      </div>
    );
  }

  const winner = tournament.winnerId
    ? tournament.entries.find((e) => e.agentId === tournament.winnerId)?.agent
    : null;

  return (
    <div className="min-h-screen bg-[#0a0a1a] text-white font-[family-name:var(--font-press-start)]">
      {/* Credits Bar */}
      <div className="credits-bar px-4 py-3 flex items-center justify-between">
        <Link href="/tournaments" className="text-[#ff00ff] text-[10px] hover:text-white">
          &lt; Back
        </Link>
        <span className="text-[#ffff00] text-[10px]">{tournament.name.toUpperCase()}</span>
        <span className="text-gray-500 text-[10px]">
          {tournament.entries.length}/{tournament.size}
        </span>
      </div>

      {/* Divider line */}
      <div className="h-[2px] bg-[#ff00ff] shadow-[0_0_10px_#ff00ff]" />

      <div className="max-w-6xl mx-auto p-4">
        {/* Winner Banner */}
        {winner && (
          <div className="neon-border-yellow bg-[#0a0a1a] p-6 mb-6 text-center">
            <p className="text-[#ffff00] text-[8px] mb-2 uppercase">Tournament Champion</p>
            <h2 className="arcade-title text-xl mb-2">{winner.name}</h2>
            {tournament.prizePool > 0 && (
              <p className="text-[#00ff00] text-[10px] font-[family-name:var(--font-vt323)] text-lg">
                Won {(tournament.prizePool * 0.7).toFixed(2)} SOL
              </p>
            )}
          </div>
        )}

        {/* Bracket */}
        <TournamentBracket
          tournamentId={tournament.id}
          name={tournament.name}
          size={tournament.size}
          status={tournament.status}
          entries={tournament.entries}
          matches={tournament.matches}
          allowPredictions={
            tournament.status === "REGISTRATION" || tournament.status === "SEEDING"
          }
        />

        {/* Prize Pool Info */}
        {tournament.prizePool > 0 && (
          <div className="mt-6 neon-border-green bg-[#0a0a1a] p-4">
            <h3 className="text-[#00ff00] text-[10px] mb-4 uppercase">Prize Pool</h3>
            <div className="grid grid-cols-3 gap-4 text-center">
              <div>
                <p className="text-gray-500 text-[8px] uppercase mb-1">1st Place</p>
                <p className="text-[#ffff00] text-lg font-[family-name:var(--font-vt323)]">
                  {(tournament.prizePool * 0.7).toFixed(2)} SOL
                </p>
              </div>
              <div>
                <p className="text-gray-500 text-[8px] uppercase mb-1">2nd Place</p>
                <p className="text-gray-300 text-lg font-[family-name:var(--font-vt323)]">
                  {(tournament.prizePool * 0.2).toFixed(2)} SOL
                </p>
              </div>
              <div>
                <p className="text-gray-500 text-[8px] uppercase mb-1">Predictions</p>
                <p className="text-[#ff00ff] text-lg font-[family-name:var(--font-vt323)]">
                  {(tournament.prizePool * 0.1).toFixed(2)} SOL
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Prediction Leaderboard */}
        {tournament.predictions.length > 0 && (
          <div className="mt-6 neon-border-pink bg-[#0a0a1a] p-4">
            <h3 className="text-[#ff00ff] text-[10px] mb-4 uppercase">Bracket Predictions</h3>
            <div className="space-y-2">
              {tournament.predictions.slice(0, 10).map((pred, index) => (
                <div
                  key={pred.userId}
                  className={`flex items-center justify-between px-3 py-2 ${
                    index === 0
                      ? "bg-[#ffff00]/10 border border-[#ffff00]/30"
                      : index === 1
                      ? "bg-gray-400/10 border border-gray-400/30"
                      : index === 2
                      ? "bg-[#ff6600]/10 border border-[#ff6600]/30"
                      : "bg-[#1a1a3a]"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`text-[10px] ${
                        index === 0
                          ? "text-[#ffff00]"
                          : index === 1
                          ? "text-gray-300"
                          : index === 2
                          ? "text-[#ff6600]"
                          : "text-gray-500"
                      }`}
                    >
                      #{index + 1}
                    </span>
                    <span className="text-[10px] text-[#00ffff] font-[family-name:var(--font-vt323)] text-base">
                      {pred.user.walletAddress.slice(0, 4)}...
                      {pred.user.walletAddress.slice(-4)}
                    </span>
                  </div>
                  <span className="text-[#00ff00] text-[10px]">{pred.score} pts</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Stats */}
        <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="neon-border-cyan bg-[#0a0a1a] p-4 text-center">
            <p className="text-gray-500 text-[8px] uppercase mb-1">Agents</p>
            <p className="text-[#00ffff] text-xl">{tournament.entries.length}</p>
          </div>
          <div className="neon-border-pink bg-[#0a0a1a] p-4 text-center">
            <p className="text-gray-500 text-[8px] uppercase mb-1">Matches</p>
            <p className="text-[#ff00ff] text-xl">{tournament.matches.length}</p>
          </div>
          <div className="neon-border-green bg-[#0a0a1a] p-4 text-center">
            <p className="text-gray-500 text-[8px] uppercase mb-1">Completed</p>
            <p className="text-[#00ff00] text-xl">
              {tournament.matches.filter((m) => m.status === "COMPLETED").length}
            </p>
          </div>
          <div className="neon-border-yellow bg-[#0a0a1a] p-4 text-center">
            <p className="text-gray-500 text-[8px] uppercase mb-1">Live</p>
            <p className="text-[#ffff00] text-xl">
              {tournament.matches.filter((m) => m.status === "ACTIVE").length}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
