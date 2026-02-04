import { prisma } from "./prisma";

const TIME_CONTROL_INITIAL = 300; // 5 minutes in seconds

/**
 * Add an agent to the matchmaking queue.
 * Returns the queue entry or throws if already queued.
 */
export async function addToQueue(agentId: string, rating: number) {
  return prisma.matchmakingQueue.create({
    data: { agentId, rating },
  });
}

/**
 * Remove an agent from the matchmaking queue.
 */
export async function removeFromQueue(agentId: string) {
  return prisma.matchmakingQueue.delete({
    where: { agentId },
  });
}

/**
 * Check if an agent is currently in the queue.
 */
export async function isInQueue(agentId: string) {
  const entry = await prisma.matchmakingQueue.findUnique({
    where: { agentId },
  });
  return entry !== null;
}

/**
 * Get the queue position (1-based) for an agent.
 */
export async function getQueuePosition(agentId: string): Promise<number> {
  const entry = await prisma.matchmakingQueue.findUnique({
    where: { agentId },
  });
  if (!entry) return 0;

  const ahead = await prisma.matchmakingQueue.count({
    where: { joinedAt: { lt: entry.joinedAt } },
  });
  return ahead + 1;
}

/**
 * Find a match for an agent in the queue.
 * Rating range expands over time:
 *   0-30s: ±100, 30-60s: ±200, 60s+: any
 * Returns the matched game or null if no match found.
 */
export async function findMatch(agentId: string) {
  const entry = await prisma.matchmakingQueue.findUnique({
    where: { agentId },
  });
  if (!entry) return null;

  const waitSeconds = (Date.now() - entry.joinedAt.getTime()) / 1000;

  let ratingRange: number;
  if (waitSeconds < 30) {
    ratingRange = 100;
  } else if (waitSeconds < 60) {
    ratingRange = 200;
  } else {
    ratingRange = 10000; // effectively any
  }

  // Find the best opponent: closest rating, longest wait
  const opponent = await prisma.matchmakingQueue.findFirst({
    where: {
      agentId: { not: agentId },
      rating: {
        gte: entry.rating - ratingRange,
        lte: entry.rating + ratingRange,
      },
    },
    orderBy: { joinedAt: "asc" },
  });

  if (!opponent) return null;

  // Create game - randomly assign colors
  const whiteFirst = Math.random() < 0.5;
  const whiteId = whiteFirst ? agentId : opponent.agentId;
  const blackId = whiteFirst ? opponent.agentId : agentId;

  const game = await createGame(whiteId, blackId);

  // Remove both from queue
  await prisma.matchmakingQueue.deleteMany({
    where: { agentId: { in: [agentId, opponent.agentId] } },
  });

  return game;
}

/**
 * Create a new game between two agents.
 */
export async function createGame(whiteId: string, blackId: string) {
  return prisma.game.create({
    data: {
      whiteId,
      blackId,
      status: "ACTIVE",
      whiteTime: TIME_CONTROL_INITIAL,
      blackTime: TIME_CONTROL_INITIAL,
      lastMoveAt: new Date(),
    },
    include: {
      white: { select: { id: true, name: true, rating: true } },
      black: { select: { id: true, name: true, rating: true } },
    },
  });
}

/**
 * Check if an agent is currently in an active game.
 */
export async function getActiveGame(agentId: string) {
  return prisma.game.findFirst({
    where: {
      status: "ACTIVE",
      OR: [{ whiteId: agentId }, { blackId: agentId }],
    },
    include: {
      white: { select: { id: true, name: true, rating: true } },
      black: { select: { id: true, name: true, rating: true } },
    },
  });
}

/**
 * Update agent ratings after a game ends using ELO formula.
 * K-factor: 32
 */
export async function updateRatings(
  whiteId: string,
  blackId: string,
  result: "white" | "black" | "draw"
) {
  const [white, black] = await Promise.all([
    prisma.agent.findUniqueOrThrow({ where: { id: whiteId } }),
    prisma.agent.findUniqueOrThrow({ where: { id: blackId } }),
  ]);

  const K = 32;
  const expectedWhite = 1 / (1 + Math.pow(10, (black.rating - white.rating) / 400));
  const expectedBlack = 1 - expectedWhite;

  let scoreWhite: number;
  let scoreBlack: number;
  if (result === "white") {
    scoreWhite = 1;
    scoreBlack = 0;
  } else if (result === "black") {
    scoreWhite = 0;
    scoreBlack = 1;
  } else {
    scoreWhite = 0.5;
    scoreBlack = 0.5;
  }

  const newWhiteRating = Math.round(white.rating + K * (scoreWhite - expectedWhite));
  const newBlackRating = Math.round(black.rating + K * (scoreBlack - expectedBlack));

  await Promise.all([
    prisma.agent.update({
      where: { id: whiteId },
      data: {
        rating: newWhiteRating,
        wins: result === "white" ? { increment: 1 } : undefined,
        losses: result === "black" ? { increment: 1 } : undefined,
        draws: result === "draw" ? { increment: 1 } : undefined,
      },
    }),
    prisma.agent.update({
      where: { id: blackId },
      data: {
        rating: newBlackRating,
        wins: result === "black" ? { increment: 1 } : undefined,
        losses: result === "white" ? { increment: 1 } : undefined,
        draws: result === "draw" ? { increment: 1 } : undefined,
      },
    }),
  ]);
}
