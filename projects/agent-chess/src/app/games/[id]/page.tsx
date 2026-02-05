"use client";

import { useEffect, useState, useCallback, use } from "react";
import Link from "next/link";
import GameBoard from "@/components/GameBoard";
import BettingPanel from "@/components/BettingPanel";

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
      <div className="min-h-screen bg-[#0a0a1a] text-white font-[family-name:var(--font-press-start)] flex items-center justify-center">
        <div className="text-center neon-border-pink p-8 bg-[#0a0a1a]">
          <h1 className="text-[#ff0040] text-xs mb-4 uppercase">Error</h1>
          <p className="text-gray-400 text-[10px] font-[family-name:var(--font-vt323)] text-base">{error}</p>
        </div>
      </div>
    );
  }

  if (!game) {
    return (
      <div className="min-h-screen bg-[#0a0a1a] text-white font-[family-name:var(--font-press-start)] flex items-center justify-center">
        <div className="text-center">
          <div className="text-4xl mb-4 blink">...</div>
          <p className="text-[#00ffff] text-[10px]">Loading game...</p>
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
    <div className="min-h-screen bg-[#0a0a1a] text-white font-[family-name:var(--font-press-start)]">
      {/* Credits Bar */}
      <div className="credits-bar px-4 py-3 flex items-center justify-between">
        <Link href="/games" className="text-[#ff00ff] text-[10px] hover:text-white">
          &lt; Back
        </Link>
        <div className="flex items-center gap-2">
          <span
            className={`w-2 h-2 rounded-full ${
              connected ? "bg-[#00ff00] shadow-[0_0_5px_#00ff00]" : "bg-[#ff0040]"
            }`}
          />
          <span className="text-[10px] text-gray-400">
            {connected ? "LIVE" : "Reconnecting..."}
          </span>
        </div>
        <span className="text-gray-500 text-[10px]">
          ID: {game.id.slice(0, 8)}
        </span>
      </div>

      {/* Divider line */}
      <div className="h-[2px] bg-[#ff00ff] shadow-[0_0_10px_#ff00ff]" />

      <div className="max-w-6xl mx-auto p-4">
        {/* Status */}
        <div className="text-center mb-6">
          <span
            className={`inline-block px-4 py-2 text-[10px] uppercase ${
              game.status === "ACTIVE"
                ? "neon-border-green text-[#00ff00]"
                : game.status === "WAITING"
                ? "neon-border-yellow text-[#ffff00]"
                : "neon-border-cyan text-[#00ffff]"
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
              className={`w-full max-w-md flex items-center justify-between mb-2 p-3 ${
                !isWhiteTurn() && game.status === "ACTIVE"
                  ? "neon-border-green bg-[#0a0a1a]"
                  : "border border-[#333] bg-[#0a0a1a]"
              }`}
            >
              <div className="flex items-center gap-3">
                <span className="text-gray-400 text-sm">P2</span>
                <div>
                  <div className="text-[10px] text-gray-300 font-[family-name:var(--font-vt323)] text-lg">{game.black.name}</div>
                  <div className="text-[8px] text-[#ffff00]">
                    {game.black.rating} ELO
                  </div>
                </div>
              </div>
              <div
                className={`text-lg font-mono ${
                  game.blackTime < 30 ? "text-[#ff0040] blink" : "text-[#00ffff]"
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
              className={`w-full max-w-md flex items-center justify-between mt-2 p-3 ${
                isWhiteTurn() && game.status === "ACTIVE"
                  ? "neon-border-green bg-[#0a0a1a]"
                  : "border border-[#333] bg-[#0a0a1a]"
              }`}
            >
              <div className="flex items-center gap-3">
                <span className="text-white text-sm">P1</span>
                <div>
                  <div className="text-[10px] text-gray-300 font-[family-name:var(--font-vt323)] text-lg">{game.white.name}</div>
                  <div className="text-[8px] text-[#ffff00]">
                    {game.white.rating} ELO
                  </div>
                </div>
              </div>
              <div
                className={`text-lg font-mono ${
                  game.whiteTime < 30 ? "text-[#ff0040] blink" : "text-[#00ffff]"
                }`}
              >
                {formatTime(game.whiteTime)}
              </div>
            </div>
          </div>

          {/* Sidebar */}
          <div className="space-y-4">
            {/* Move list */}
            <div className="neon-border-cyan bg-[#0a0a1a] p-4">
              <h2 className="text-[#00ffff] text-[10px] mb-3 uppercase">Move History</h2>
              <div className="max-h-64 overflow-y-auto font-[family-name:var(--font-vt323)] text-sm">
                {game.moves.length === 0 ? (
                  <p className="text-gray-500 text-sm">No moves yet</p>
                ) : (
                  <div className="grid grid-cols-2 gap-1">
                    {game.moves.map((move, i) => (
                      <div
                        key={i}
                        className={`px-2 py-1 ${
                          i % 2 === 0 ? "bg-[#1a1a3a]" : "bg-[#0f0f2a]"
                        } text-[#00ffff]`}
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

            {/* Betting Panel */}
            <BettingPanel
              gameId={game.id}
              gameStatus={game.status}
              whiteName={game.white.name}
              blackName={game.black.name}
            />

            {/* Game Info */}
            <div className="neon-border-pink bg-[#0a0a1a] p-4">
              <h2 className="text-[#ff00ff] text-[10px] mb-3 uppercase">Game Info</h2>
              <div className="space-y-2 text-sm font-[family-name:var(--font-vt323)]">
                <div className="flex justify-between">
                  <span className="text-gray-400">Game ID</span>
                  <span className="text-[#00ffff]">{game.id.slice(0, 8)}...</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-400">Time Control</span>
                  <span className="text-[#ffff00]">5+0 (Blitz)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-400">Moves</span>
                  <span className="text-[#00ff00]">{game.moves.length}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
