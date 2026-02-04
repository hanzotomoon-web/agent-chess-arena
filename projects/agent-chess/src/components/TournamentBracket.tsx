"use client";

import { useState, useMemo } from "react";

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

  const getAgentDisplay = (agentId: string | null, matchId: string, isTop: boolean) => {
    if (!agentId) {
      return (
        <div className="text-gray-500 italic text-sm px-2 py-1">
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
          px-3 py-2 rounded transition-all flex items-center justify-between gap-2
          ${isWinner ? "bg-green-900/50 text-green-300 font-bold" : ""}
          ${isLoser ? "bg-red-900/30 text-gray-500 line-through" : ""}
          ${!isWinner && !isLoser ? "bg-gray-700" : ""}
          ${isPredicted && !isWinner ? "ring-2 ring-purple-500" : ""}
          ${canPredict ? "cursor-pointer hover:bg-gray-600" : ""}
        `}
      >
        <span className="truncate">
          {agent?.name || "Unknown"}
        </span>
        {agent?.rating && (
          <span className="text-xs text-gray-400">
            {agent.rating}
          </span>
        )}
        {isPredicted && (
          <span className="text-purple-400 text-xs">★</span>
        )}
      </div>
    );
  };

  const getMatchStatusBadge = (match: Match) => {
    switch (match.status) {
      case "ACTIVE":
        return (
          <span className="text-xs bg-yellow-600 text-yellow-100 px-1.5 py-0.5 rounded animate-pulse">
            LIVE
          </span>
        );
      case "COMPLETED":
        return (
          <span className="text-xs bg-green-600 text-green-100 px-1.5 py-0.5 rounded">
            ✓
          </span>
        );
      case "READY":
        return (
          <span className="text-xs bg-blue-600 text-blue-100 px-1.5 py-0.5 rounded">
            Ready
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <div className="bg-gray-900 rounded-lg p-4 overflow-x-auto">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xl font-bold">{name}</h2>
        <div className="flex items-center gap-2">
          <span
            className={`
              px-2 py-1 rounded text-sm
              ${status === "REGISTRATION" ? "bg-blue-600" : ""}
              ${status === "SEEDING" ? "bg-yellow-600" : ""}
              ${status === "ACTIVE" ? "bg-green-600" : ""}
              ${status === "COMPLETED" ? "bg-gray-600" : ""}
            `}
          >
            {status}
          </span>
          <span className="text-gray-400 text-sm">{size} agents</span>
        </div>
      </div>

      {/* Legend */}
      {allowPredictions && (
        <div className="mb-4 text-sm text-gray-400 flex items-center gap-4">
          <span>Click agents to predict winners</span>
          <span className="flex items-center gap-1">
            <span className="text-purple-400">★</span> Your pick
          </span>
        </div>
      )}

      {/* Bracket Grid */}
      <div className="flex gap-4" style={{ minWidth: rounds.length * 200 }}>
        {rounds.map((round) => (
          <div key={round} className="flex-1 min-w-[180px]">
            <div className="text-center text-sm text-gray-400 mb-2 font-medium">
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
                    bg-gray-800 rounded-lg overflow-hidden border
                    ${selectedMatch === match.id ? "border-purple-500" : "border-gray-700"}
                    ${match.status === "ACTIVE" ? "border-yellow-500" : ""}
                  `}
                  onClick={() => setSelectedMatch(match.id === selectedMatch ? null : match.id)}
                >
                  {/* Match Header */}
                  <div className="flex items-center justify-between px-2 py-1 bg-gray-750 border-b border-gray-700">
                    <span className="text-xs text-gray-500">
                      M{match.position + 1}
                    </span>
                    {getMatchStatusBadge(match)}
                  </div>

                  {/* Agents */}
                  <div className="divide-y divide-gray-700">
                    {getAgentDisplay(match.agent1Id, match.id, true)}
                    {getAgentDisplay(match.agent2Id, match.id, false)}
                  </div>

                  {/* Link to game if active */}
                  {match.game && match.status === "ACTIVE" && (
                    <a
                      href={`/games/${match.game.id}`}
                      className="block text-center text-xs text-purple-400 hover:text-purple-300 py-1 bg-gray-750"
                      onClick={(e) => e.stopPropagation()}
                    >
                      Watch Game →
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Entries List (before bracket is generated) */}
      {status === "REGISTRATION" && entries.length > 0 && (
        <div className="mt-6 border-t border-gray-700 pt-4">
          <h3 className="text-sm font-medium text-gray-400 mb-2">
            Registered ({entries.length}/{size})
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            {entries.map((entry) => (
              <div
                key={entry.agentId}
                className="bg-gray-800 rounded px-3 py-2 flex items-center justify-between"
              >
                <span className="truncate">{entry.agent.name}</span>
                <span className="text-xs text-gray-400">{entry.agent.rating}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Seeding display */}
      {status === "SEEDING" && entries.length > 0 && (
        <div className="mt-6 border-t border-gray-700 pt-4">
          <h3 className="text-sm font-medium text-gray-400 mb-2">Seeds</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            {entries
              .filter((e) => e.seed !== null)
              .sort((a, b) => (a.seed || 0) - (b.seed || 0))
              .map((entry) => (
                <div
                  key={entry.agentId}
                  className="bg-gray-800 rounded px-3 py-2 flex items-center gap-2"
                >
                  <span className="text-yellow-500 font-bold">#{entry.seed}</span>
                  <span className="truncate flex-1">{entry.agent.name}</span>
                  <span className="text-xs text-gray-400">{entry.agent.rating}</span>
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
