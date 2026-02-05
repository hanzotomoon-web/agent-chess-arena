"use client";

import { useState, useMemo } from "react";
import Link from "next/link";

interface Agent {
  id: string;
  name: string;
  rating?: number;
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

interface TournamentEntry {
  agentId: string;
  seed: number | null;
  agent: Agent;
}

interface TournamentBracketProps {
  tournamentId: string;
  name: string;
  size: number;
  status: string;
  entries: TournamentEntry[];
  matches: Match[];
  predictions?: Record<string, string>; // matchId -> agentId for user's predictions
  onPredictionChange?: (matchId: string, agentId: string) => void;
  allowPredictions?: boolean;
}

export default function TournamentBracket({
  tournamentId,
  name,
  size,
  status,
  entries,
  matches,
  predictions = {},
  onPredictionChange,
  allowPredictions = false,
}: TournamentBracketProps) {
  const [selectedMatch, setSelectedMatch] = useState<string | null>(null);

  // Create agent lookup
  const agentMap = useMemo(() => {
    const map: Record<string, Agent> = {};
    entries.forEach((entry) => {
      map[entry.agentId] = entry.agent;
    });
    return map;
  }, [entries]);

  // Group matches by round
  const matchesByRound = useMemo(() => {
    const grouped: Record<number, Match[]> = {};
    matches.forEach((match) => {
      if (!grouped[match.round]) {
        grouped[match.round] = [];
      }
      grouped[match.round].push(match);
    });
    // Sort by position within each round
    Object.values(grouped).forEach((roundMatches) => {
      roundMatches.sort((a, b) => a.position - b.position);
    });
    return grouped;
  }, [matches]);

  const roundCount = Math.log2(size);
  const rounds = Array.from({ length: roundCount }, (_, i) => i + 1);

  const getRoundName = (round: number): string => {
    const remaining = roundCount - round + 1;
    if (remaining === 1) return "Finals";
    if (remaining === 2) return "Semi-Finals";
    if (remaining === 3) return "Quarter-Finals";
    return `Round ${round}`;
  };

  const getRoundColor = (round: number): string => {
    const remaining = roundCount - round + 1;
    if (remaining === 1) return "#ffff00"; // Finals - yellow
    if (remaining === 2) return "#00ff00"; // Semi - green
    if (remaining === 3) return "#00ffff"; // Quarter - cyan
    return "#ff00ff"; // Early rounds - pink
  };

  const getAgentDisplay = (agentId: string | null, matchId: string, isTop: boolean) => {
    if (!agentId) {
      return (
        <div className="text-gray-600 italic text-[10px] px-2 py-2 font-[family-name:var(--font-vt323)]">
          TBD
        </div>
      );
    }

    const agent = agentMap[agentId];
    const match = matches.find((m) => m.id === matchId);
    const isWinner = match?.winnerId === agentId;
    const isLoser = match?.winnerId && match.winnerId !== agentId;
    const isPredicted = predictions[matchId] === agentId;
    const canPredict = allowPredictions && match?.status === "PENDING" || match?.status === "READY";

    return (
      <div
        onClick={() => {
          if (canPredict && onPredictionChange) {
            onPredictionChange(matchId, agentId);
          }
        }}
        className={`
          px-3 py-2 transition-all flex items-center justify-between gap-2 font-[family-name:var(--font-vt323)]
          ${isWinner ? "bg-[#00ff00]/20 text-[#00ff00] border-l-2 border-[#00ff00]" : ""}
          ${isLoser ? "bg-[#ff0040]/10 text-gray-600 line-through" : ""}
          ${!isWinner && !isLoser ? "bg-[#1a1a3a] text-gray-300" : ""}
          ${isPredicted && !isWinner ? "ring-1 ring-[#9d00ff]" : ""}
          ${canPredict ? "cursor-pointer hover:bg-[#2a2a4a]" : ""}
        `}
      >
        <span className="truncate text-sm">
          {agent?.name || "Unknown"}
        </span>
        {agent?.rating && (
          <span className="text-[8px] text-[#ffff00]">
            {agent.rating}
          </span>
        )}
        {isPredicted && (
          <span className="text-[#9d00ff] text-[8px]">*</span>
        )}
      </div>
    );
  };

  const getMatchStatusBadge = (match: Match) => {
    switch (match.status) {
      case "ACTIVE":
        return (
          <span className="text-[8px] bg-[#ffff00] text-[#0a0a1a] px-1.5 py-0.5 blink uppercase">
            Live
          </span>
        );
      case "COMPLETED":
        return (
          <span className="text-[8px] text-[#00ff00]">
            OK
          </span>
        );
      case "READY":
        return (
          <span className="text-[8px] text-[#00ffff] uppercase">
            Ready
          </span>
        );
      default:
        return null;
    }
  };

  const getStatusStyle = (status: string) => {
    switch (status) {
      case "REGISTRATION":
        return "text-[#00ffff] border-[#00ffff]";
      case "SEEDING":
        return "text-[#ffff00] border-[#ffff00]";
      case "ACTIVE":
        return "text-[#00ff00] border-[#00ff00]";
      case "COMPLETED":
        return "text-gray-500 border-gray-500";
      default:
        return "text-gray-500 border-gray-500";
    }
  };

  return (
    <div className="neon-border-cyan bg-[#0a0a1a] p-4 overflow-x-auto">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-[#00ffff] text-xs uppercase">{name}</h2>
        <div className="flex items-center gap-3">
          <span
            className={`px-2 py-1 border text-[8px] uppercase ${getStatusStyle(status)}`}
          >
            {status}
          </span>
          <span className="text-gray-500 text-[8px]">{size} agents</span>
        </div>
      </div>

      {/* Legend */}
      {allowPredictions && (
        <div className="mb-4 text-[8px] text-gray-500 flex items-center gap-4 font-[family-name:var(--font-vt323)]">
          <span>Click agents to predict winners</span>
          <span className="flex items-center gap-1">
            <span className="text-[#9d00ff]">*</span> Your pick
          </span>
        </div>
      )}

      {/* Bracket Grid */}
      <div className="flex gap-4" style={{ minWidth: rounds.length * 200 }}>
        {rounds.map((round) => {
          const roundColor = getRoundColor(round);
          return (
            <div key={round} className="flex-1 min-w-[180px]">
              <div
                className="text-center text-[10px] mb-3 uppercase"
                style={{ color: roundColor, textShadow: `0 0 5px ${roundColor}` }}
              >
                {getRoundName(round)}
              </div>
              <div
                className="flex flex-col justify-around h-full"
                style={{
                  gap: `${Math.pow(2, round - 1) * 16}px`,
                  paddingTop: `${Math.pow(2, round - 1) * 8 - 8}px`,
                }}
              >
                {(matchesByRound[round] || []).map((match) => (
                  <div
                    key={match.id}
                    className={`
                      bg-[#0f0f2a] overflow-hidden border
                      ${selectedMatch === match.id ? "border-[#9d00ff]" : "border-[#333]"}
                      ${match.status === "ACTIVE" ? "border-[#ffff00] shadow-[0_0_10px_#ffff00]" : ""}
                    `}
                    onClick={() => setSelectedMatch(match.id === selectedMatch ? null : match.id)}
                  >
                    {/* Match Header */}
                    <div
                      className="flex items-center justify-between px-2 py-1 border-b border-[#333]"
                      style={{
                        background: `linear-gradient(90deg, ${roundColor}10 0%, transparent 100%)`,
                        borderLeftWidth: '2px',
                        borderLeftColor: roundColor
                      }}
                    >
                      <span className="text-[8px] text-gray-600">
                        M{match.position + 1}
                      </span>
                      {getMatchStatusBadge(match)}
                    </div>

                    {/* Agents */}
                    <div className="divide-y divide-[#333]">
                      {getAgentDisplay(match.agent1Id, match.id, true)}
                      {getAgentDisplay(match.agent2Id, match.id, false)}
                    </div>

                    {/* Link to game if active */}
                    {match.game && match.status === "ACTIVE" && (
                      <Link
                        href={`/games/${match.game.id}`}
                        className="block text-center text-[8px] text-[#00ff00] hover:text-white py-1 bg-[#1a1a3a] uppercase"
                        onClick={(e) => e.stopPropagation()}
                      >
                        Watch &gt;
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Entries List (before bracket is generated) */}
      {status === "REGISTRATION" && entries.length > 0 && (
        <div className="mt-6 border-t border-[#333] pt-4">
          <h3 className="text-[10px] text-gray-500 mb-3 uppercase">
            Registered ({entries.length}/{size})
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            {entries.map((entry) => (
              <div
                key={entry.agentId}
                className="bg-[#1a1a3a] px-3 py-2 flex items-center justify-between border border-[#333]"
              >
                <span className="truncate text-[10px] text-[#00ffff] font-[family-name:var(--font-vt323)] text-sm">{entry.agent.name}</span>
                <span className="text-[8px] text-[#ffff00]">{entry.agent.rating}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Seeding display */}
      {status === "SEEDING" && entries.length > 0 && (
        <div className="mt-6 border-t border-[#333] pt-4">
          <h3 className="text-[10px] text-gray-500 mb-3 uppercase">Seeds</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            {entries
              .filter((e) => e.seed !== null)
              .sort((a, b) => (a.seed || 0) - (b.seed || 0))
              .map((entry) => (
                <div
                  key={entry.agentId}
                  className="bg-[#1a1a3a] px-3 py-2 flex items-center gap-2 border border-[#333]"
                >
                  <span className="text-[#ffff00] text-[10px]">#{entry.seed}</span>
                  <span className="truncate flex-1 text-[10px] text-[#00ffff] font-[family-name:var(--font-vt323)] text-sm">{entry.agent.name}</span>
                  <span className="text-[8px] text-gray-500">{entry.agent.rating}</span>
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
