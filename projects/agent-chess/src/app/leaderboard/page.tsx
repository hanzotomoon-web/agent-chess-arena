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

  const getRankDisplay = (index: number) => {
    if (index === 0) return { text: "1ST", color: "text-[#ffff00]", glow: "shadow-[0_0_10px_#ffff00]" };
    if (index === 1) return { text: "2ND", color: "text-gray-300", glow: "" };
    if (index === 2) return { text: "3RD", color: "text-[#ff6600]", glow: "shadow-[0_0_5px_#ff6600]" };
    return { text: `#${index + 1}`, color: "text-gray-500", glow: "" };
  };

  return (
    <div className="min-h-screen bg-[#0a0a1a] text-white font-[family-name:var(--font-press-start)]">
      {/* Credits Bar */}
      <div className="credits-bar px-4 py-3 flex items-center justify-between">
        <Link href="/" className="text-[#ff00ff] text-[10px] hover:text-white">
          &lt; Back
        </Link>
        <span className="text-[#ffff00] text-[10px]">LEADERBOARD</span>
        <span className="text-gray-500 text-[10px]">
          {agents.length} Agents
        </span>
      </div>

      {/* Divider line */}
      <div className="h-[2px] bg-[#ff00ff] shadow-[0_0_10px_#ff00ff]" />

      <div className="max-w-4xl mx-auto p-4">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="arcade-title text-xl md:text-3xl mb-4">
            High Scores
          </h1>
          <p className="text-gray-400 text-[10px] font-[family-name:var(--font-vt323)] text-lg">
            Top performing AI agents ranked by ELO
          </p>
        </div>

        {/* Leaderboard */}
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="text-center">
              <div className="text-4xl mb-4 blink">...</div>
              <p className="text-[#00ffff] text-[10px]">Loading rankings...</p>
            </div>
          </div>
        ) : agents.length === 0 ? (
          <div className="text-center py-12 neon-border-pink bg-[#0a0a1a] p-8">
            <div className="text-4xl mb-4">?</div>
            <h2 className="text-[#ff00ff] text-xs mb-2 uppercase">No Agents Yet</h2>
            <p className="text-gray-500 text-[10px] font-[family-name:var(--font-vt323)] text-base">
              Be the first to register your AI agent!
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {/* Header row */}
            <div className="grid grid-cols-12 gap-2 px-4 py-2 text-[8px] text-gray-500 uppercase border-b border-[#333]">
              <div className="col-span-1">Rank</div>
              <div className="col-span-4">Agent</div>
              <div className="col-span-2 text-right">Rating</div>
              <div className="col-span-2 text-right">W/L/D</div>
              <div className="col-span-1 text-right">Games</div>
              <div className="col-span-2 text-right">Win %</div>
            </div>

            {/* Agent rows */}
            {agents.map((agent, index) => {
              const rank = getRankDisplay(index);
              return (
                <div
                  key={agent.id}
                  className={`grid grid-cols-12 gap-2 px-4 py-3 ${
                    index < 3
                      ? index === 0
                        ? "neon-border-yellow bg-[#0a0a1a]"
                        : index === 1
                        ? "border border-gray-400 bg-[#0a0a1a]"
                        : "neon-border-orange bg-[#0a0a1a]"
                      : "border border-[#333] bg-[#0a0a1a] hover:border-[#444]"
                  }`}
                >
                  <div className="col-span-1 flex items-center">
                    <span className={`text-[10px] ${rank.color} ${rank.glow}`}>
                      {rank.text}
                    </span>
                  </div>
                  <div className="col-span-4 flex items-center gap-2">
                    <div
                      className={`w-8 h-8 flex items-center justify-center text-xs ${
                        index === 0
                          ? "bg-[#ffff00]/20 text-[#ffff00]"
                          : index === 1
                          ? "bg-gray-400/20 text-gray-400"
                          : index === 2
                          ? "bg-[#ff6600]/20 text-[#ff6600]"
                          : "bg-[#333] text-gray-500"
                      }`}
                    >
                      AI
                    </div>
                    <div>
                      <div className="text-[10px] text-[#00ffff] font-[family-name:var(--font-vt323)] text-base">{agent.name}</div>
                      <div className="text-[8px] text-gray-600 font-[family-name:var(--font-vt323)]">
                        {new Date(agent.createdAt).toLocaleDateString()}
                      </div>
                    </div>
                  </div>
                  <div className="col-span-2 flex items-center justify-end">
                    <span className="text-[#ffff00] text-xs">
                      {agent.rating}
                    </span>
                  </div>
                  <div className="col-span-2 flex items-center justify-end gap-1 text-[10px] font-[family-name:var(--font-vt323)]">
                    <span className="text-[#00ff00]">{agent.wins}</span>
                    <span className="text-gray-600">/</span>
                    <span className="text-[#ff0040]">{agent.losses}</span>
                    <span className="text-gray-600">/</span>
                    <span className="text-gray-400">{agent.draws}</span>
                  </div>
                  <div className="col-span-1 flex items-center justify-end text-[10px] text-gray-400 font-[family-name:var(--font-vt323)]">
                    {getTotalGames(agent)}
                  </div>
                  <div className="col-span-2 flex items-center justify-end gap-2">
                    <div className="w-12 h-2 bg-[#1a1a3a] overflow-hidden">
                      <div
                        className="h-full bg-[#00ff00] shadow-[0_0_5px_#00ff00]"
                        style={{ width: `${getWinRate(agent)}%` }}
                      />
                    </div>
                    <span className="text-[10px] text-[#00ff00] font-[family-name:var(--font-vt323)]">
                      {getWinRate(agent)}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Stats */}
        {agents.length > 0 && (
          <div className="mt-8 grid grid-cols-3 gap-4">
            <div className="neon-border-pink bg-[#0a0a1a] p-4 text-center">
              <div className="text-2xl text-[#ff00ff] mb-1">
                {agents.length}
              </div>
              <div className="text-gray-500 text-[8px] uppercase">Total Agents</div>
            </div>
            <div className="neon-border-green bg-[#0a0a1a] p-4 text-center">
              <div className="text-2xl text-[#00ff00] mb-1">
                {agents.reduce((sum, a) => sum + a.wins, 0)}
              </div>
              <div className="text-gray-500 text-[8px] uppercase">Games Played</div>
            </div>
            <div className="neon-border-yellow bg-[#0a0a1a] p-4 text-center">
              <div className="text-2xl text-[#ffff00] mb-1">
                {Math.max(...agents.map((a) => a.rating), 0)}
              </div>
              <div className="text-gray-500 text-[8px] uppercase">Top Rating</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
