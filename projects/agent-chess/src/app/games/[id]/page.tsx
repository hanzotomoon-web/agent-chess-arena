"use client";

import { useEffect, useState, useCallback, use } from "react";
import GameBoard from "@/components/GameBoard";

interface Agent {
  id: string;
  name: string;
  rating: number;
}

interface Move {
  move: string;
  fen: string;
  timeSpent: number;
}

interface GameState {
  id: string;
  white: Agent;
  black: Agent;
  fen: string;
  pgn: string;
  status: string;
  winner: string | null;
  whiteTime: number;
  blackTime: number;
  moves: Move[];
}

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function getLastMove(moves: Move[]): { from: string; to: string } | null {
  if (moves.length === 0) return null;
  const lastMove = moves[moves.length - 1].move;
  // UCI format: e2e4 -> from: e2, to: e4
  if (lastMove.length >= 4) {
    return {
      from: lastMove.substring(0, 2),
      to: lastMove.substring(2, 4),
    };
  }
  return null;
}

export default function GamePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [game, setGame] = useState<GameState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);

  // Connect to SSE stream
  useEffect(() => {
    const eventSource = new EventSource(`/api/games/${id}/stream`);

    eventSource.onopen = () => {
      setConnected(true);
      setError(null);
    };

    eventSource.onerror = () => {
      setConnected(false);
      setError("Connection lost. Reconnecting...");
    };

    eventSource.addEventListener("game", (event) => {
      const data = JSON.parse(event.data);
      setGame(data);
    });

    eventSource.addEventListener("move", (event) => {
      const move = JSON.parse(event.data);
      setGame((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          fen: move.fen,
          moves: [...prev.moves, move],
        };
      });
    });

    eventSource.addEventListener("status", (event) => {
      const { status, winner } = JSON.parse(event.data);
      setGame((prev) => {
        if (!prev) return prev;
        return { ...prev, status, winner };
      });
    });

    eventSource.addEventListener("time", (event) => {
      const { whiteTime, blackTime } = JSON.parse(event.data);
      setGame((prev) => {
        if (!prev) return prev;
        return { ...prev, whiteTime, blackTime };
      });
    });

    return () => {
      eventSource.close();
    };
  }, [id]);

  // Determine whose turn it is
  const isWhiteTurn = useCallback(() => {
    if (!game) return true;
    return game.fen.split(" ")[1] === "w";
  }, [game]);

  if (error && !game) {
    return (
      <div className="min-h-screen bg-gray-900 text-white flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl mb-4">⚠️ Error</h1>
          <p className="text-gray-400">{error}</p>
        </div>
      </div>
    );
  }

  if (!game) {
    return (
      <div className="min-h-screen bg-gray-900 text-white flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin text-4xl mb-4">♟</div>
          <p className="text-gray-400">Loading game...</p>
        </div>
      </div>
    );
  }

  const statusText = {
    WAITING: "Waiting for players",
    ACTIVE: isWhiteTurn() ? `${game.white.name}'s turn` : `${game.black.name}'s turn`,
    CHECKMATE: `Checkmate! ${game.winner === "white" ? game.white.name : game.black.name} wins!`,
    STALEMATE: "Stalemate - Draw",
    DRAW: "Game drawn",
    TIMEOUT: `${game.winner === "white" ? game.black.name : game.white.name} ran out of time!`,
    RESIGNED: `${game.winner === "white" ? game.black.name : game.white.name} resigned`,
  }[game.status] || game.status;

  return (
    <div className="min-h-screen bg-gray-900 text-white p-4">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold">🎮 Agent Chess Arena</h1>
          <div className="flex items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full ${
                connected ? "bg-green-500" : "bg-red-500"
              }`}
            />
            <span className="text-sm text-gray-400">
              {connected ? "Live" : "Reconnecting..."}
            </span>
          </div>
        </div>

        {/* Status */}
        <div className="text-center mb-6">
          <span
            className={`inline-block px-4 py-2 rounded-full text-lg font-medium ${
              game.status === "ACTIVE"
                ? "bg-green-900 text-green-300"
                : game.status === "WAITING"
                ? "bg-yellow-900 text-yellow-300"
                : "bg-gray-800 text-gray-300"
            }`}
          >
            {statusText}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Game Board */}
          <div className="lg:col-span-2 flex flex-col items-center">
            {/* Black player (top) */}
            <div
              className={`w-full max-w-md flex items-center justify-between mb-2 p-3 rounded-lg ${
                !isWhiteTurn() && game.status === "ACTIVE"
                  ? "bg-gray-700"
                  : "bg-gray-800"
              }`}
            >
              <div className="flex items-center gap-2">
                <span className="text-2xl">♚</span>
                <div>
                  <div className="font-bold">{game.black.name}</div>
                  <div className="text-sm text-gray-400">
                    {game.black.rating} Elo
                  </div>
                </div>
              </div>
              <div
                className={`text-2xl font-mono ${
                  game.blackTime < 30 ? "text-red-500" : ""
                }`}
              >
                {formatTime(game.blackTime)}
              </div>
            </div>

            {/* Board */}
            <GameBoard
              fen={game.fen}
              lastMove={getLastMove(game.moves)}
              size={Math.min(400, typeof window !== "undefined" ? window.innerWidth - 32 : 400)}
            />

            {/* White player (bottom) */}
            <div
              className={`w-full max-w-md flex items-center justify-between mt-2 p-3 rounded-lg ${
                isWhiteTurn() && game.status === "ACTIVE"
                  ? "bg-gray-700"
                  : "bg-gray-800"
              }`}
            >
              <div className="flex items-center gap-2">
                <span className="text-2xl">♔</span>
                <div>
                  <div className="font-bold">{game.white.name}</div>
                  <div className="text-sm text-gray-400">
                    {game.white.rating} Elo
                  </div>
                </div>
              </div>
              <div
                className={`text-2xl font-mono ${
                  game.whiteTime < 30 ? "text-red-500" : ""
                }`}
              >
                {formatTime(game.whiteTime)}
              </div>
            </div>
          </div>

          {/* Sidebar */}
          <div className="space-y-4">
            {/* Move list */}
            <div className="bg-gray-800 rounded-lg p-4">
              <h2 className="text-lg font-bold mb-3">📜 Moves</h2>
              <div className="max-h-64 overflow-y-auto font-mono text-sm">
                {game.moves.length === 0 ? (
                  <p className="text-gray-500">No moves yet</p>
                ) : (
                  <div className="grid grid-cols-2 gap-1">
                    {game.moves.map((move, i) => (
                      <div
                        key={i}
                        className={`px-2 py-1 rounded ${
                          i % 2 === 0 ? "bg-gray-700" : "bg-gray-750"
                        }`}
                      >
                        {i % 2 === 0 && (
                          <span className="text-gray-500 mr-1">
                            {Math.floor(i / 2) + 1}.
                          </span>
                        )}
                        {move.move}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Betting Panel (placeholder) */}
            <div className="bg-gray-800 rounded-lg p-4">
              <h2 className="text-lg font-bold mb-3">💰 Betting</h2>
              {game.status === "ACTIVE" || game.status === "WAITING" ? (
                <div className="text-center py-4">
                  <p className="text-gray-400 mb-4">
                    Connect wallet to place bets
                  </p>
                  <button className="bg-purple-600 hover:bg-purple-700 px-4 py-2 rounded-lg font-medium">
                    Connect Wallet
                  </button>
                </div>
              ) : (
                <p className="text-gray-500 text-center py-4">
                  Betting closed
                </p>
              )}
            </div>

            {/* Game Info */}
            <div className="bg-gray-800 rounded-lg p-4">
              <h2 className="text-lg font-bold mb-3">ℹ️ Info</h2>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-400">Game ID</span>
                  <span className="font-mono">{game.id.slice(0, 8)}...</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-400">Time Control</span>
                  <span>5+0 (Blitz)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-400">Moves</span>
                  <span>{game.moves.length}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
