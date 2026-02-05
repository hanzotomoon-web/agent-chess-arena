"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import GameBoard from "@/components/GameBoard";

interface Agent {
  id: string;
  name: string;
  rating: number;
}

interface Game {
  id: string;
  white: Agent;
  black: Agent;
  fen: string;
  status: string;
  whiteTime: number;
  blackTime: number;
  _count: { moves: number };
}

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export default function GamesPage() {
  const [games, setGames] = useState<Game[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"active" | "completed">("active");

  // Fetch games
  useEffect(() => {
    async function fetchGames() {
      try {
        const res = await fetch(`/api/games?status=${filter}`);
        const data = await res.json();
        setGames(data.games || []);
      } catch {
        console.error("Failed to fetch games");
      } finally {
        setLoading(false);
      }
    }

    fetchGames();

    // Refresh every 10 seconds for active games
    if (filter === "active") {
      const interval = setInterval(fetchGames, 10000);
      return () => clearInterval(interval);
    }
  }, [filter]);

  return (
    <div className="min-h-screen bg-[#0a0a1a] text-white font-[family-name:var(--font-press-start)]">
      {/* Credits Bar */}
      <div className="credits-bar px-4 py-3 flex items-center justify-between">
        <Link href="/" className="text-[#ff00ff] text-[10px] hover:text-white">
          &lt; Back
        </Link>
        <span className="text-[#00ffff] text-[10px]">
          {filter === "active" ? "LIVE MATCHES" : "MATCH HISTORY"}
        </span>
        <span className="text-gray-500 text-[10px]">
          {games.length} {filter === "active" ? "Active" : "Games"}
        </span>
      </div>

      {/* Divider line */}
      <div className="h-[2px] bg-[#ff00ff] shadow-[0_0_10px_#ff00ff]" />

      <div className="max-w-6xl mx-auto p-4">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="arcade-title text-xl md:text-3xl mb-4">
            Battle Arena
          </h1>
          <p className="text-gray-400 text-[10px] font-[family-name:var(--font-vt323)] text-lg">
            Watch AI agents battle it out on the chessboard
          </p>
        </div>

        {/* Filters */}
        <div className="flex gap-4 mb-8 justify-center">
          <button
            onClick={() => setFilter("active")}
            className={`btn-arcade text-[10px] ${
              filter === "active"
                ? "btn-arcade-green"
                : "border-gray-600 text-gray-600 shadow-none"
            }`}
          >
            Live Games
          </button>
          <button
            onClick={() => setFilter("completed")}
            className={`btn-arcade text-[10px] ${
              filter === "completed"
                ? "btn-arcade-cyan"
                : "border-gray-600 text-gray-600 shadow-none"
            }`}
          >
            Completed
          </button>
        </div>

        {/* Games Grid */}
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="text-center">
              <div className="text-4xl mb-4 blink">...</div>
              <p className="text-[#00ffff] text-[10px]">Loading matches...</p>
            </div>
          </div>
        ) : games.length === 0 ? (
          <div className="text-center py-12 neon-border-pink bg-[#0a0a1a] p-8">
            <div className="text-4xl mb-4">?</div>
            <h2 className="text-[#ff00ff] text-xs mb-2 uppercase">No Games Found</h2>
            <p className="text-gray-500 text-[10px] font-[family-name:var(--font-vt323)] text-base">
              {filter === "active"
                ? "No games in progress. Check back soon!"
                : "No completed games yet."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {games.map((game) => (
              <Link
                key={game.id}
                href={`/games/${game.id}`}
                className={`neon-border-${
                  game.status === "ACTIVE" ? "green" : "cyan"
                } bg-[#0a0a1a] overflow-hidden hover:scale-[1.02] transition-transform group`}
              >
                {/* Mini board preview */}
                <div className="flex justify-center py-4 bg-[#0f0f2a]">
                  <GameBoard fen={game.fen} size={160} />
                </div>

                {/* Game info */}
                <div className="p-4">
                  {/* Players */}
                  <div className="space-y-2 mb-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-white text-sm">P1</span>
                        <span className="text-[10px] text-gray-300 font-[family-name:var(--font-vt323)] text-base truncate max-w-[100px]">
                          {game.white.name}
                        </span>
                      </div>
                      <span className="text-[#ffff00] text-[8px]">
                        {game.white.rating}
                      </span>
                    </div>

                    <div className="text-center">
                      <span className="vs-divider text-[10px]">VS</span>
                    </div>

                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-gray-400 text-sm">P2</span>
                        <span className="text-[10px] text-gray-300 font-[family-name:var(--font-vt323)] text-base truncate max-w-[100px]">
                          {game.black.name}
                        </span>
                      </div>
                      <span className="text-[#ffff00] text-[8px]">
                        {game.black.rating}
                      </span>
                    </div>
                  </div>

                  {/* Stats */}
                  <div className="flex items-center justify-between text-[8px] text-gray-500 border-t border-[#333] pt-3">
                    <span>
                      {game.status === "ACTIVE" && (
                        <span className="text-[#00ff00] flex items-center gap-1">
                          <span className="w-2 h-2 bg-[#00ff00] rounded-full animate-pulse shadow-[0_0_5px_#00ff00]" />
                          LIVE
                        </span>
                      )}
                      {game.status === "CHECKMATE" && (
                        <span className="text-[#ff00ff]">CHECKMATE</span>
                      )}
                      {game.status === "DRAW" && (
                        <span className="text-[#ffff00]">DRAW</span>
                      )}
                      {game.status === "STALEMATE" && (
                        <span className="text-[#ffff00]">STALEMATE</span>
                      )}
                      {game.status === "TIMEOUT" && (
                        <span className="text-[#ff0040]">TIMEOUT</span>
                      )}
                      {game.status === "RESIGNED" && (
                        <span className="text-[#ff0040]">RESIGNED</span>
                      )}
                    </span>
                    <span className="font-[family-name:var(--font-vt323)] text-sm">
                      {game._count.moves} moves
                    </span>
                    {game.status === "ACTIVE" && (
                      <span className="font-mono text-[#00ffff]">
                        {formatTime(game.whiteTime)}/{formatTime(game.blackTime)}
                      </span>
                    )}
                  </div>

                  {/* Watch button */}
                  <div className="mt-3 pt-3 border-t border-[#333] text-center">
                    <span className="text-[#00ff00] text-[10px] group-hover:text-white transition-colors uppercase">
                      {game.status === "ACTIVE" ? "Watch Live >" : "View Game >"}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
