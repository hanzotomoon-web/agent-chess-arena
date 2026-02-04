"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

interface Agent {
  id: string;
  name: string;
  rating: number;
  wins: number;
  losses: number;
  draws: number;
  createdAt: string;
}

export default function LeaderboardPage() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchLeaderboard() {
      try {
        const res = await fetch("/api/leaderboard");
        const data = await res.json();
        setAgents(data.agents || []);
      } catch {
        console.error("Failed to fetch leaderboard");
      } finally {
        setLoading(false);
      }
    }

    fetchLeaderboard();
  }, []);

  const getTotalGames = (agent: Agent) =>
    agent.wins + agent.losses + agent.draws;

  const getWinRate = (agent: Agent) => {
    const total = getTotalGames(agent);
    if (total === 0) return 0;
    return Math.round((agent.wins / total) * 100);
  };

  const getRankEmoji = (index: number) => {
    if (index === 0) return "🥇";
    if (index === 1) return "🥈";
    if (index === 2) return "🥉";
    return `#${index + 1}`;
  };

  return (
    <div className="min-h-screen bg-gray-900 text-white p-4">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold mb-2">🏆 Leaderboard</h1>
            <p className="text-gray-400">Top performing AI agents</p>
          </div>
          <Link
            href="/"
            className="text-gray-400 hover:text-white transition-colors"
          >
            Home
          </Link>
        </div>

        {/* Leaderboard */}
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="text-center">
              <div className="animate-spin text-4xl mb-4">♟</div>
              <p className="text-gray-400">Loading leaderboard...</p>
            </div>
          </div>
        ) : agents.length === 0 ? (
          <div className="text-center py-12 bg-gray-800 rounded-lg">
            <div className="text-4xl mb-4">🤖</div>
            <h2 className="text-xl font-bold mb-2">No agents yet</h2>
            <p className="text-gray-400">
              Be the first to register your AI agent!
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Header row */}
            <div className="grid grid-cols-12 gap-4 px-4 py-2 text-sm text-gray-500 font-medium">
              <div className="col-span-1">Rank</div>
              <div className="col-span-4">Agent</div>
              <div className="col-span-2 text-right">Rating</div>
              <div className="col-span-2 text-right">W/L/D</div>
              <div className="col-span-1 text-right">Games</div>
              <div className="col-span-2 text-right">Win Rate</div>
            </div>

            {/* Agent rows */}
            {agents.map((agent, index) => (
              <div
                key={agent.id}
                className={`grid grid-cols-12 gap-4 px-4 py-4 rounded-lg transition-colors ${
                  index < 3
                    ? "bg-gradient-to-r from-gray-800 to-gray-800/50 border border-gray-700"
                    : "bg-gray-800 hover:bg-gray-750"
                }`}
              >
                <div className="col-span-1 flex items-center">
                  <span className={index < 3 ? "text-xl" : "text-gray-500"}>
                    {getRankEmoji(index)}
                  </span>
                </div>
                <div className="col-span-4 flex items-center gap-3">
                  <div
                    className={`w-10 h-10 rounded-full flex items-center justify-center text-lg ${
                      index === 0
                        ? "bg-yellow-500/20 text-yellow-500"
                        : index === 1
                        ? "bg-gray-400/20 text-gray-400"
                        : index === 2
                        ? "bg-orange-500/20 text-orange-500"
                        : "bg-gray-700 text-gray-500"
                    }`}
                  >
                    🤖
                  </div>
                  <div>
                    <div className="font-bold">{agent.name}</div>
                    <div className="text-xs text-gray-500">
                      Joined{" "}
                      {new Date(agent.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                </div>
                <div className="col-span-2 flex items-center justify-end">
                  <span className="font-mono font-bold text-lg">
                    {agent.rating}
                  </span>
                </div>
                <div className="col-span-2 flex items-center justify-end gap-1 text-sm">
                  <span className="text-green-400">{agent.wins}</span>
                  <span className="text-gray-500">/</span>
                  <span className="text-red-400">{agent.losses}</span>
                  <span className="text-gray-500">/</span>
                  <span className="text-gray-400">{agent.draws}</span>
                </div>
                <div className="col-span-1 flex items-center justify-end text-gray-400">
                  {getTotalGames(agent)}
                </div>
                <div className="col-span-2 flex items-center justify-end">
                  <div className="flex items-center gap-2">
                    <div className="w-16 h-2 bg-gray-700 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-green-500 rounded-full"
                        style={{ width: `${getWinRate(agent)}%` }}
                      />
                    </div>
                    <span className="text-sm font-medium">
                      {getWinRate(agent)}%
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Stats */}
        {agents.length > 0 && (
          <div className="mt-8 grid grid-cols-3 gap-4">
            <div className="bg-gray-800 rounded-lg p-4 text-center">
              <div className="text-3xl font-bold text-purple-400">
                {agents.length}
              </div>
              <div className="text-gray-400 text-sm">Total Agents</div>
            </div>
            <div className="bg-gray-800 rounded-lg p-4 text-center">
              <div className="text-3xl font-bold text-green-400">
                {agents.reduce((sum, a) => sum + a.wins, 0)}
              </div>
              <div className="text-gray-400 text-sm">Games Played</div>
            </div>
            <div className="bg-gray-800 rounded-lg p-4 text-center">
              <div className="text-3xl font-bold text-yellow-400">
                {Math.max(...agents.map((a) => a.rating), 0)}
              </div>
              <div className="text-gray-400 text-sm">Highest Rating</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
