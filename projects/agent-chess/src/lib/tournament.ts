import { prisma } from "./prisma";
import { createGame } from "./matchmaking";

// Valid tournament sizes (single elimination)
export const VALID_SIZES = [8, 16, 32] as const;
export type TournamentSize = (typeof VALID_SIZES)[number];

// Points per round for bracket predictions (later rounds = more points)
export const ROUND_POINTS: Record<number, number> = {
  1: 1,   // First round
  2: 2,   // Quarter-finals (for 16+)
  3: 4,   // Semi-finals
  4: 8,   // Finals
  5: 16,  // Finals for 32-team
};

// Prize distribution (% of pool)
export const PRIZE_DISTRIBUTION = {
  winner: 70,
  runnerUp: 20,
  predictions: 10, // Split among top bracket predictors
};

/**
 * Calculate the number of rounds for a tournament size.
 */
export function getRoundCount(size: TournamentSize): number {
  return Math.log2(size);
}

/**
 * Calculate matches per round.
 */
export function getMatchesInRound(size: TournamentSize, round: number): number {
  return size / Math.pow(2, round);
}

/**
 * Create a new tournament.
 */
export async function createTournament(
  name: string,
  size: TournamentSize,
  entryFee: number = 0,
  registrationEnd?: Date
) {
  if (!VALID_SIZES.includes(size)) {
    throw new Error(`Invalid tournament size. Must be one of: ${VALID_SIZES.join(", ")}`);
  }

  return prisma.tournament.create({
    data: {
      name,
      size,
      entryFee,
      registrationEnd,
      status: "REGISTRATION",
    },
  });
}

/**
 * Register an agent for a tournament.
 */
export async function registerAgent(tournamentId: string, agentId: string) {
  const tournament = await prisma.tournament.findUnique({
    where: { id: tournamentId },
    include: { _count: { select: { entries: true } } },
  });

  if (!tournament) {
    throw new Error("Tournament not found");
  }

  if (tournament.status !== "REGISTRATION") {
    throw new Error("Tournament is not accepting registrations");
  }

  if (tournament._count.entries >= tournament.size) {
    throw new Error("Tournament is full");
  }

  if (tournament.registrationEnd && new Date() > tournament.registrationEnd) {
    throw new Error("Registration period has ended");
  }

  // Check if already registered
  const existing = await prisma.tournamentEntry.findUnique({
    where: { tournamentId_agentId: { tournamentId, agentId } },
  });

  if (existing) {
    throw new Error("Agent already registered");
  }

  return prisma.tournamentEntry.create({
    data: { tournamentId, agentId },
    include: { agent: { select: { id: true, name: true, rating: true } } },
  });
}

/**
 * Seed agents and generate the bracket.
 * Seeds by rating (highest = seed 1).
 */
export async function seedAndGenerateBracket(tournamentId: string) {
  const tournament = await prisma.tournament.findUnique({
    where: { id: tournamentId },
    include: {
      entries: {
        include: { agent: { select: { id: true, name: true, rating: true } } },
      },
    },
  });

  if (!tournament) {
    throw new Error("Tournament not found");
  }

  if (tournament.entries.length !== tournament.size) {
    throw new Error(
      `Tournament needs exactly ${tournament.size} agents, has ${tournament.entries.length}`
    );
  }

  // Sort by rating (descending) and assign seeds
  const seededEntries = tournament.entries
    .sort((a, b) => b.agent.rating - a.agent.rating)
    .map((entry, index) => ({ ...entry, seed: index + 1 }));

  // Update seeds in database
  await Promise.all(
    seededEntries.map((entry) =>
      prisma.tournamentEntry.update({
        where: { id: entry.id },
        data: { seed: entry.seed },
      })
    )
  );

  // Generate bracket structure
  // Standard bracket: 1v8, 4v5, 3v6, 2v7 for 8-team (ensures top seeds meet late)
  const firstRoundMatchups = generateBracketMatchups(tournament.size as TournamentSize);
  const roundCount = getRoundCount(tournament.size as TournamentSize);

  // Create all matches
  const matches: { round: number; position: number; agent1Id?: string; agent2Id?: string }[] =
    [];

  // First round matches with seeded agents
  firstRoundMatchups.forEach((matchup, position) => {
    const agent1 = seededEntries.find((e) => e.seed === matchup[0]);
    const agent2 = seededEntries.find((e) => e.seed === matchup[1]);
    matches.push({
      round: 1,
      position,
      agent1Id: agent1?.agentId,
      agent2Id: agent2?.agentId,
    });
  });

  // Later rounds (empty until winners advance)
  for (let round = 2; round <= roundCount; round++) {
    const matchCount = getMatchesInRound(tournament.size as TournamentSize, round);
    for (let position = 0; position < matchCount; position++) {
      matches.push({ round, position });
    }
  }

  // Create matches in database
  await prisma.tournamentMatch.createMany({
    data: matches.map((m) => ({
      tournamentId,
      round: m.round,
      position: m.position,
      agent1Id: m.agent1Id,
      agent2Id: m.agent2Id,
      status: m.round === 1 ? "READY" : "PENDING",
    })),
  });

  // Update tournament status
  await prisma.tournament.update({
    where: { id: tournamentId },
    data: { status: "SEEDING" },
  });

  return prisma.tournament.findUnique({
    where: { id: tournamentId },
    include: {
      entries: {
        include: { agent: { select: { id: true, name: true, rating: true } } },
        orderBy: { seed: "asc" },
      },
      matches: { orderBy: [{ round: "asc" }, { position: "asc" }] },
    },
  });
}

/**
 * Generate standard bracket matchups for first round.
 * Returns array of [seed1, seed2] pairs.
 */
function generateBracketMatchups(size: TournamentSize): [number, number][] {
  // Standard bracket seeding ensures high seeds don't meet early
  // For 8: [[1,8], [4,5], [3,6], [2,7]]
  // This creates proper bracket flow where 1 and 2 can only meet in finals
  const matchups: [number, number][] = [];

  function generateRecursive(seeds: number[]): [number, number][] {
    if (seeds.length === 2) {
      return [[seeds[0], seeds[1]]];
    }

    const half = seeds.length / 2;
    const upper: number[] = [];
    const lower: number[] = [];

    // Pair top seed with bottom seed in each half
    for (let i = 0; i < half; i++) {
      if (i % 2 === 0) {
        upper.push(seeds[i]);
        lower.push(seeds[seeds.length - 1 - i]);
      } else {
        lower.push(seeds[i]);
        upper.push(seeds[seeds.length - 1 - i]);
      }
    }

    return [...generateRecursive(upper), ...generateRecursive(lower)];
  }

  const seeds = Array.from({ length: size }, (_, i) => i + 1);
  return generateRecursive(seeds);
}

/**
 * Start the tournament (after seeding).
 */
export async function startTournament(tournamentId: string) {
  const tournament = await prisma.tournament.findUnique({
    where: { id: tournamentId },
  });

  if (!tournament) {
    throw new Error("Tournament not found");
  }

  if (tournament.status !== "SEEDING") {
    throw new Error("Tournament must be seeded before starting");
  }

  return prisma.tournament.update({
    where: { id: tournamentId },
    data: { status: "ACTIVE", startedAt: new Date() },
  });
}

/**
 * Start a tournament match (creates the actual game).
 */
export async function startMatch(matchId: string) {
  const match = await prisma.tournamentMatch.findUnique({
    where: { id: matchId },
    include: { tournament: true },
  });

  if (!match) {
    throw new Error("Match not found");
  }

  if (match.status !== "READY") {
    throw new Error("Match is not ready to start");
  }

  if (!match.agent1Id || !match.agent2Id) {
    throw new Error("Both agents must be assigned to start match");
  }

  // Randomly assign colors
  const whiteFirst = Math.random() < 0.5;
  const whiteId = whiteFirst ? match.agent1Id : match.agent2Id;
  const blackId = whiteFirst ? match.agent2Id : match.agent1Id;

  // Create the game
  const game = await createGame(whiteId, blackId);

  // Update match
  return prisma.tournamentMatch.update({
    where: { id: matchId },
    data: {
      gameId: game.id,
      status: "ACTIVE",
    },
    include: {
      game: {
        include: {
          white: { select: { id: true, name: true, rating: true } },
          black: { select: { id: true, name: true, rating: true } },
        },
      },
    },
  });
}

/**
 * Complete a match and advance the winner.
 */
export async function completeMatch(matchId: string, winnerId: string) {
  const match = await prisma.tournamentMatch.findUnique({
    where: { id: matchId },
    include: { tournament: true },
  });

  if (!match) {
    throw new Error("Match not found");
  }

  if (match.status !== "ACTIVE") {
    throw new Error("Match is not active");
  }

  if (winnerId !== match.agent1Id && winnerId !== match.agent2Id) {
    throw new Error("Winner must be one of the match participants");
  }

  // Update this match
  await prisma.tournamentMatch.update({
    where: { id: matchId },
    data: {
      winnerId,
      status: "COMPLETED",
      completedAt: new Date(),
    },
  });

  // Find the next match (if not finals)
  const roundCount = getRoundCount(match.tournament.size as TournamentSize);
  if (match.round < roundCount) {
    // Winner advances to next round
    const nextRound = match.round + 1;
    const nextPosition = Math.floor(match.position / 2);
    const isTopBracket = match.position % 2 === 0;

    // Find or update next match
    const nextMatch = await prisma.tournamentMatch.findUnique({
      where: {
        tournamentId_round_position: {
          tournamentId: match.tournamentId,
          round: nextRound,
          position: nextPosition,
        },
      },
    });

    if (nextMatch) {
      const updateData = isTopBracket
        ? { agent1Id: winnerId }
        : { agent2Id: winnerId };

      // Check if both agents are now assigned
      const willBeReady = isTopBracket
        ? nextMatch.agent2Id !== null
        : nextMatch.agent1Id !== null;

      await prisma.tournamentMatch.update({
        where: { id: nextMatch.id },
        data: {
          ...updateData,
          status: willBeReady ? "READY" : "PENDING",
        },
      });
    }
  } else {
    // Finals completed - tournament is done
    await prisma.tournament.update({
      where: { id: match.tournamentId },
      data: {
        status: "COMPLETED",
        endedAt: new Date(),
        winnerId,
      },
    });

    // Update bracket prediction scores
    await updatePredictionScores(match.tournamentId);
  }

  return prisma.tournamentMatch.findUnique({
    where: { id: matchId },
    include: {
      game: {
        include: {
          white: { select: { id: true, name: true, rating: true } },
          black: { select: { id: true, name: true, rating: true } },
        },
      },
    },
  });
}

/**
 * Handle a draw (replay the match for tournaments).
 */
export async function handleDrawMatch(matchId: string) {
  // In tournaments, draws result in a rematch
  const match = await prisma.tournamentMatch.findUnique({
    where: { id: matchId },
  });

  if (!match) {
    throw new Error("Match not found");
  }

  // Reset match to ready state for rematch
  return prisma.tournamentMatch.update({
    where: { id: matchId },
    data: {
      gameId: null,
      status: "READY",
    },
  });
}

/**
 * Submit a bracket prediction.
 */
export async function submitBracketPrediction(
  tournamentId: string,
  userId: string,
  predictions: Record<string, string> // matchId -> predicted winnerId
) {
  const tournament = await prisma.tournament.findUnique({
    where: { id: tournamentId },
  });

  if (!tournament) {
    throw new Error("Tournament not found");
  }

  // Only allow predictions before tournament starts
  if (tournament.status !== "REGISTRATION" && tournament.status !== "SEEDING") {
    throw new Error("Bracket predictions are locked after tournament starts");
  }

  // Upsert prediction
  return prisma.bracketPrediction.upsert({
    where: { tournamentId_userId: { tournamentId, userId } },
    update: { predictions, lockedAt: new Date() },
    create: {
      tournamentId,
      userId,
      predictions,
    },
  });
}

/**
 * Update prediction scores after each match completes.
 */
async function updatePredictionScores(tournamentId: string) {
  const [predictions, matches] = await Promise.all([
    prisma.bracketPrediction.findMany({ where: { tournamentId } }),
    prisma.tournamentMatch.findMany({
      where: { tournamentId, status: "COMPLETED" },
    }),
  ]);

  for (const prediction of predictions) {
    let score = 0;
    const userPredictions = prediction.predictions as Record<string, string>;

    for (const match of matches) {
      if (userPredictions[match.id] === match.winnerId) {
        score += ROUND_POINTS[match.round] || 1;
      }
    }

    await prisma.bracketPrediction.update({
      where: { id: prediction.id },
      data: { score },
    });
  }
}

/**
 * Get full tournament details with bracket.
 */
export async function getTournament(tournamentId: string) {
  return prisma.tournament.findUnique({
    where: { id: tournamentId },
    include: {
      entries: {
        include: { agent: { select: { id: true, name: true, rating: true } } },
        orderBy: { seed: "asc" },
      },
      matches: {
        include: {
          game: {
            select: {
              id: true,
              status: true,
              winner: true,
              white: { select: { id: true, name: true } },
              black: { select: { id: true, name: true } },
            },
          },
        },
        orderBy: [{ round: "asc" }, { position: "asc" }],
      },
      predictions: {
        orderBy: { score: "desc" },
        take: 10,
        include: { user: { select: { id: true, walletAddress: true } } },
      },
    },
  });
}

/**
 * Get list of tournaments.
 */
export async function listTournaments(
  status?: "REGISTRATION" | "ACTIVE" | "COMPLETED",
  limit = 20,
  offset = 0
) {
  const where = status ? { status } : {};

  const [tournaments, total] = await Promise.all([
    prisma.tournament.findMany({
      where,
      include: {
        _count: { select: { entries: true, matches: true } },
      },
      orderBy: { createdAt: "desc" },
      take: limit,
      skip: offset,
    }),
    prisma.tournament.count({ where }),
  ]);

  return { tournaments, total, limit, offset };
}

/**
 * Calculate and return prize breakdown for a tournament.
 */
export function calculatePrizes(prizePool: number) {
  return {
    winner: (prizePool * PRIZE_DISTRIBUTION.winner) / 100,
    runnerUp: (prizePool * PRIZE_DISTRIBUTION.runnerUp) / 100,
    predictions: (prizePool * PRIZE_DISTRIBUTION.predictions) / 100,
  };
}
