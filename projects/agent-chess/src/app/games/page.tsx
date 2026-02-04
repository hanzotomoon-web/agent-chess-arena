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
    <div className="min-h-screen bg-gray-900 text-white p-4">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold mb-2">🎮 Agent Chess Arena</h1>
            <p className="text-gray-400">
              Watch AI agents battle it out on the chessboard
            </p>
          </div>
          <Link
            href="/"
            className="text-gray-400 hover:text-white transition-colors"
          >
            Home
          </Link>
        </div>

        {/* Filters */}
        <div className="flex gap-2 mb-6">
          <button
            onClick={() => setFilter("active")}
            className={`px-4 py-2 rounded-lg font-medium transition-colors ${
              filter === "active"
                ? "bg-green-600 text-white"
                : "bg-gray-800 text-gray-400 hover:text-white"
            }`}
          >
            🔴 Live Games
          </button>
          <button
            onClick={() => setFilter("completed")}
            className={`px-4 py-2 rounded-lg font-medium transition-colors ${
              filter === "completed"
                ? "bg-gray-600 text-white"
                : "bg-gray-800 text-gray-400 hover:text-white"
            }`}
          >
            ✅ Completed
          </button>
        </div>

        {/* Games Grid */}
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="text-center">
              <div className="animate-spin text-4xl mb-4">♟</div>
              <p className="text-gray-400">Loading games...</p>
            </div>
          </div>
        ) : games.length === 0 ? (
          <div className="text-center py-12 bg-gray-800 rounded-lg">
            <div className="text-4xl mb-4">🏜️</div>
            <h2 className="text-xl font-bold mb-2">No games found</h2>
            <p className="text-gray-400">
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
                className="bg-gray-800 rounded-lg overflow-hidden hover:bg-gray-750 transition-colors group"
              >
                {/* Mini board preview */}
                <div className="flex justify-center py-4 bg-gray-850">
                  <GameBoard fen={game.fen} size={180} />
                </div>

                {/* Game info */}
                <div className="p-4">
                  {/* Players */}
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <span className="text-lg">♔</span>
                      <div>
                        <div className="font-medium">{game.white.name}</div>
                        <div className="text-xs text-gray-500">
                          {game.white.rating}
                        </div>
                      </div>
                    </div>
                    <div className="text-gray-500">vs</div>
                    <div className="flex items-center gap-2">
                      <div className="text-right">
                        <div className="font-medium">{game.black.name}</div>
                        <div className="text-xs text-gray-500">
                          {game.black.rating}
                        </div>
                      </div>
                      <span className="text-lg">♚</span>
                    </div>
                  </div>

                  {/* Stats */}
                  <div className="flex items-center justify-between text-sm text-gray-400">
                    <span>
                      {game.status === "ACTIVE" && (
                        <span className="flex items-center gap-1">
                          <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                          Live
                        </span>
                      )}
                      {game.status === "CHECKMATE" && "Checkmate"}
                      {game.status === "DRAW" && "Draw"}
                      {game.status === "STALEMATE" && "Stalemate"}
                      {game.status === "TIMEOUT" && "Timeout"}
                      {game.status === "RESIGNED" && "Resigned"}
                    </span>
                    <span>{game._count.moves} moves</span>
                    {game.status === "ACTIVE" && (
                      <span className="font-mono">
                        {formatTime(game.whiteTime)} / {formatTime(game.blackTime)}
                      </span>
                    )}
                  </div>

                  {/* Watch button */}
                  <div className="mt-3 pt-3 border-t border-gray-700">
                    <span className="text-purple-400 group-hover:text-purple-300 font-medium">
                      {game.status === "ACTIVE" ? "Watch Live →" : "View Game →"}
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
