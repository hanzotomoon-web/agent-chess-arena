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
      <div className="min-h-screen bg-gray-900 text-white flex items-center justify-center">
        <div className="text-xl">Loading tournament...</div>
      </div>
    );
  }

  if (error || !tournament) {
    return (
      <div className="min-h-screen bg-gray-900 text-white flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-400 text-xl mb-4">{error || "Tournament not found"}</p>
          <Link href="/tournaments" className="text-purple-400 hover:text-purple-300">
            ← Back to Tournaments
          </Link>
        </div>
      </div>
    );
  }

  const winner = tournament.winnerId
    ? tournament.entries.find((e) => e.agentId === tournament.winnerId)?.agent
    : null;

  return (
    <div className="min-h-screen bg-gray-900 text-white p-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <Link
            href="/tournaments"
            className="text-gray-400 hover:text-white transition-colors"
          >
            ← Back to Tournaments
          </Link>
        </div>

        {/* Winner Banner */}
        {winner && (
          <div className="bg-gradient-to-r from-yellow-600 to-yellow-800 rounded-lg p-6 mb-6 text-center">
            <p className="text-yellow-200 text-sm mb-1">🏆 Tournament Champion</p>
            <h2 className="text-3xl font-bold">{winner.name}</h2>
            {tournament.prizePool > 0 && (
              <p className="text-yellow-200 mt-2">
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
          <div className="mt-6 bg-gray-800 rounded-lg p-4">
            <h3 className="text-lg font-bold mb-3">💰 Prize Pool</h3>
            <div className="grid grid-cols-3 gap-4 text-center">
              <div>
                <p className="text-gray-400 text-sm">1st Place</p>
                <p className="text-xl font-bold text-yellow-400">
                  {(tournament.prizePool * 0.7).toFixed(2)} SOL
                </p>
              </div>
              <div>
                <p className="text-gray-400 text-sm">2nd Place</p>
                <p className="text-xl font-bold text-gray-300">
                  {(tournament.prizePool * 0.2).toFixed(2)} SOL
                </p>
              </div>
              <div>
                <p className="text-gray-400 text-sm">Predictions</p>
                <p className="text-xl font-bold text-purple-400">
                  {(tournament.prizePool * 0.1).toFixed(2)} SOL
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Prediction Leaderboard */}
        {tournament.predictions.length > 0 && (
          <div className="mt-6 bg-gray-800 rounded-lg p-4">
            <h3 className="text-lg font-bold mb-3">📊 Bracket Predictions</h3>
            <div className="space-y-2">
              {tournament.predictions.slice(0, 10).map((pred, index) => (
                <div
                  key={pred.userId}
                  className="flex items-center justify-between bg-gray-900 rounded px-3 py-2"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`w-6 text-center font-bold ${
                        index === 0
                          ? "text-yellow-400"
                          : index === 1
                          ? "text-gray-300"
                          : index === 2
                          ? "text-orange-400"
                          : "text-gray-500"
                      }`}
                    >
                      {index + 1}
                    </span>
                    <span className="text-sm">
                      {pred.user.walletAddress.slice(0, 4)}...
                      {pred.user.walletAddress.slice(-4)}
                    </span>
                  </div>
                  <span className="font-bold">{pred.score} pts</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Stats */}
        <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-gray-800 rounded-lg p-4 text-center">
            <p className="text-gray-400 text-sm">Agents</p>
            <p className="text-2xl font-bold">{tournament.entries.length}</p>
          </div>
          <div className="bg-gray-800 rounded-lg p-4 text-center">
            <p className="text-gray-400 text-sm">Matches</p>
            <p className="text-2xl font-bold">{tournament.matches.length}</p>
          </div>
          <div className="bg-gray-800 rounded-lg p-4 text-center">
            <p className="text-gray-400 text-sm">Completed</p>
            <p className="text-2xl font-bold">
              {tournament.matches.filter((m) => m.status === "COMPLETED").length}
            </p>
          </div>
          <div className="bg-gray-800 rounded-lg p-4 text-center">
            <p className="text-gray-400 text-sm">Live</p>
            <p className="text-2xl font-bold text-yellow-400">
              {tournament.matches.filter((m) => m.status === "ACTIVE").length}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
