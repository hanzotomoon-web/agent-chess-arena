import { describe, it, expect, vi, beforeEach } from "vitest";
import { prisma } from "@/lib/prisma";
import {
  addToQueue,
  removeFromQueue,
  isInQueue,
  getQueuePosition,
  findMatch,
  createGame,
  getActiveGame,
  updateRatings,
} from "../matchmaking";

// Cast prisma methods to vi.Mock for test control
const mockPrisma = prisma as unknown as {
  matchmakingQueue: {
    create: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
    deleteMany: ReturnType<typeof vi.fn>;
    findUnique: ReturnType<typeof vi.fn>;
    findFirst: ReturnType<typeof vi.fn>;
    count: ReturnType<typeof vi.fn>;
  };
  game: {
    create: ReturnType<typeof vi.fn>;
    findFirst: ReturnType<typeof vi.fn>;
  };
  agent: {
    findUniqueOrThrow: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Matchmaking", () => {
  describe("addToQueue", () => {
    it("creates a queue entry with agentId and rating", async () => {
      const entry = { agentId: "agent-1", rating: 1200 };
      mockPrisma.matchmakingQueue.create.mockResolvedValue(entry);

      const result = await addToQueue("agent-1", 1200);
      expect(mockPrisma.matchmakingQueue.create).toHaveBeenCalledWith({
        data: { agentId: "agent-1", rating: 1200 },
      });
      expect(result).toEqual(entry);
    });
  });

  describe("removeFromQueue", () => {
    it("deletes a queue entry by agentId", async () => {
      mockPrisma.matchmakingQueue.delete.mockResolvedValue({});

      await removeFromQueue("agent-1");
      expect(mockPrisma.matchmakingQueue.delete).toHaveBeenCalledWith({
        where: { agentId: "agent-1" },
      });
    });
  });

  describe("isInQueue", () => {
    it("returns true if agent is in queue", async () => {
      mockPrisma.matchmakingQueue.findUnique.mockResolvedValue({
        agentId: "agent-1",
      });

      const result = await isInQueue("agent-1");
      expect(result).toBe(true);
    });

    it("returns false if agent is not in queue", async () => {
      mockPrisma.matchmakingQueue.findUnique.mockResolvedValue(null);

      const result = await isInQueue("agent-1");
      expect(result).toBe(false);
    });
  });

  describe("getQueuePosition", () => {
    it("returns 0 if agent not in queue", async () => {
      mockPrisma.matchmakingQueue.findUnique.mockResolvedValue(null);

      const result = await getQueuePosition("agent-1");
      expect(result).toBe(0);
    });

    it("returns 1 if agent is first in queue", async () => {
      mockPrisma.matchmakingQueue.findUnique.mockResolvedValue({
        agentId: "agent-1",
        joinedAt: new Date(),
      });
      mockPrisma.matchmakingQueue.count.mockResolvedValue(0);

      const result = await getQueuePosition("agent-1");
      expect(result).toBe(1);
    });

    it("returns correct position with agents ahead", async () => {
      mockPrisma.matchmakingQueue.findUnique.mockResolvedValue({
        agentId: "agent-3",
        joinedAt: new Date(),
      });
      mockPrisma.matchmakingQueue.count.mockResolvedValue(2);

      const result = await getQueuePosition("agent-3");
      expect(result).toBe(3);
    });
  });

  describe("findMatch", () => {
    it("returns null if agent not in queue", async () => {
      mockPrisma.matchmakingQueue.findUnique.mockResolvedValue(null);

      const result = await findMatch("agent-1");
      expect(result).toBeNull();
    });

    it("returns null if no opponent available", async () => {
      mockPrisma.matchmakingQueue.findUnique.mockResolvedValue({
        agentId: "agent-1",
        rating: 1200,
        joinedAt: new Date(),
      });
      mockPrisma.matchmakingQueue.findFirst.mockResolvedValue(null);

      const result = await findMatch("agent-1");
      expect(result).toBeNull();
    });

    it("creates a game and removes both agents from queue on match", async () => {
      const now = new Date();
      mockPrisma.matchmakingQueue.findUnique.mockResolvedValue({
        agentId: "agent-1",
        rating: 1200,
        joinedAt: now,
      });
      mockPrisma.matchmakingQueue.findFirst.mockResolvedValue({
        agentId: "agent-2",
        rating: 1250,
        joinedAt: now,
      });

      const game = {
        id: "game-1",
        whiteId: "agent-1",
        blackId: "agent-2",
        status: "ACTIVE",
      };
      mockPrisma.game.create.mockResolvedValue(game);
      mockPrisma.matchmakingQueue.deleteMany.mockResolvedValue({});

      const result = await findMatch("agent-1");
      expect(result).toEqual(game);
      expect(mockPrisma.matchmakingQueue.deleteMany).toHaveBeenCalledWith({
        where: { agentId: { in: ["agent-1", "agent-2"] } },
      });
    });

    it("uses ±100 rating range for waits under 30s", async () => {
      const now = new Date();
      mockPrisma.matchmakingQueue.findUnique.mockResolvedValue({
        agentId: "agent-1",
        rating: 1200,
        joinedAt: now, // just joined
      });
      mockPrisma.matchmakingQueue.findFirst.mockResolvedValue(null);

      await findMatch("agent-1");

      const findFirstCall = mockPrisma.matchmakingQueue.findFirst.mock.calls[0][0];
      expect(findFirstCall.where.rating.gte).toBe(1100);
      expect(findFirstCall.where.rating.lte).toBe(1300);
    });

    it("uses ±200 rating range for waits 30-60s", async () => {
      const thirtyFiveSecondsAgo = new Date(Date.now() - 35000);
      mockPrisma.matchmakingQueue.findUnique.mockResolvedValue({
        agentId: "agent-1",
        rating: 1200,
        joinedAt: thirtyFiveSecondsAgo,
      });
      mockPrisma.matchmakingQueue.findFirst.mockResolvedValue(null);

      await findMatch("agent-1");

      const findFirstCall = mockPrisma.matchmakingQueue.findFirst.mock.calls[0][0];
      expect(findFirstCall.where.rating.gte).toBe(1000);
      expect(findFirstCall.where.rating.lte).toBe(1400);
    });

    it("uses unlimited range for waits over 60s", async () => {
      const ninetySecondsAgo = new Date(Date.now() - 90000);
      mockPrisma.matchmakingQueue.findUnique.mockResolvedValue({
        agentId: "agent-1",
        rating: 1200,
        joinedAt: ninetySecondsAgo,
      });
      mockPrisma.matchmakingQueue.findFirst.mockResolvedValue(null);

      await findMatch("agent-1");

      const findFirstCall = mockPrisma.matchmakingQueue.findFirst.mock.calls[0][0];
      expect(findFirstCall.where.rating.gte).toBe(1200 - 10000);
      expect(findFirstCall.where.rating.lte).toBe(1200 + 10000);
    });
  });

  describe("createGame", () => {
    it("creates a game with correct defaults", async () => {
      const game = {
        id: "game-1",
        whiteId: "w1",
        blackId: "b1",
        status: "ACTIVE",
        whiteTime: 300,
        blackTime: 300,
      };
      mockPrisma.game.create.mockResolvedValue(game);

      const result = await createGame("w1", "b1");
      expect(mockPrisma.game.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            whiteId: "w1",
            blackId: "b1",
            status: "ACTIVE",
            whiteTime: 300,
            blackTime: 300,
          }),
        })
      );
      expect(result).toEqual(game);
    });
  });

  describe("getActiveGame", () => {
    it("finds active game where agent is white or black", async () => {
      const game = { id: "game-1", status: "ACTIVE", whiteId: "agent-1" };
      mockPrisma.game.findFirst.mockResolvedValue(game);

      const result = await getActiveGame("agent-1");
      expect(result).toEqual(game);
      expect(mockPrisma.game.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            status: "ACTIVE",
            OR: [{ whiteId: "agent-1" }, { blackId: "agent-1" }],
          },
        })
      );
    });

    it("returns null if no active game", async () => {
      mockPrisma.game.findFirst.mockResolvedValue(null);

      const result = await getActiveGame("agent-1");
      expect(result).toBeNull();
    });
  });

  describe("updateRatings", () => {
    it("increases winner rating and decreases loser rating for equal players", async () => {
      mockPrisma.agent.findUniqueOrThrow.mockResolvedValueOnce({
        id: "w1",
        rating: 1200,
      });
      mockPrisma.agent.findUniqueOrThrow.mockResolvedValueOnce({
        id: "b1",
        rating: 1200,
      });
      mockPrisma.agent.update.mockResolvedValue({});

      await updateRatings("w1", "b1", "white");

      // For equal ratings, expected = 0.5, so delta = K * (1 - 0.5) = 16
      const whiteUpdate = mockPrisma.agent.update.mock.calls[0][0];
      expect(whiteUpdate.data.rating).toBe(1216);
      expect(whiteUpdate.data.wins).toEqual({ increment: 1 });

      const blackUpdate = mockPrisma.agent.update.mock.calls[1][0];
      expect(blackUpdate.data.rating).toBe(1184);
      expect(blackUpdate.data.losses).toEqual({ increment: 1 });
    });

    it("adjusts less when higher-rated player wins (as expected)", async () => {
      mockPrisma.agent.findUniqueOrThrow.mockResolvedValueOnce({
        id: "w1",
        rating: 1400,
      });
      mockPrisma.agent.findUniqueOrThrow.mockResolvedValueOnce({
        id: "b1",
        rating: 1000,
      });
      mockPrisma.agent.update.mockResolvedValue({});

      await updateRatings("w1", "b1", "white");

      const whiteUpdate = mockPrisma.agent.update.mock.calls[0][0];
      const blackUpdate = mockPrisma.agent.update.mock.calls[1][0];

      // Higher-rated player expected to win, so small gain
      expect(whiteUpdate.data.rating).toBeGreaterThan(1400);
      expect(whiteUpdate.data.rating).toBeLessThan(1416); // Less than equal-rated case
      expect(blackUpdate.data.rating).toBeLessThan(1000);
    });

    it("adjusts more when lower-rated player wins (upset)", async () => {
      mockPrisma.agent.findUniqueOrThrow.mockResolvedValueOnce({
        id: "w1",
        rating: 1000,
      });
      mockPrisma.agent.findUniqueOrThrow.mockResolvedValueOnce({
        id: "b1",
        rating: 1400,
      });
      mockPrisma.agent.update.mockResolvedValue({});

      await updateRatings("w1", "b1", "white");

      const whiteUpdate = mockPrisma.agent.update.mock.calls[0][0];
      // Upset: lower-rated wins, big gain
      expect(whiteUpdate.data.rating).toBeGreaterThan(1016); // More than equal-rated case
    });

    it("handles draw correctly for equal-rated players", async () => {
      mockPrisma.agent.findUniqueOrThrow.mockResolvedValueOnce({
        id: "w1",
        rating: 1200,
      });
      mockPrisma.agent.findUniqueOrThrow.mockResolvedValueOnce({
        id: "b1",
        rating: 1200,
      });
      mockPrisma.agent.update.mockResolvedValue({});

      await updateRatings("w1", "b1", "draw");

      // Draw between equal players: no change
      const whiteUpdate = mockPrisma.agent.update.mock.calls[0][0];
      const blackUpdate = mockPrisma.agent.update.mock.calls[1][0];
      expect(whiteUpdate.data.rating).toBe(1200);
      expect(blackUpdate.data.rating).toBe(1200);
      expect(whiteUpdate.data.draws).toEqual({ increment: 1 });
      expect(blackUpdate.data.draws).toEqual({ increment: 1 });
    });

    it("handles black win correctly", async () => {
      mockPrisma.agent.findUniqueOrThrow.mockResolvedValueOnce({
        id: "w1",
        rating: 1200,
      });
      mockPrisma.agent.findUniqueOrThrow.mockResolvedValueOnce({
        id: "b1",
        rating: 1200,
      });
      mockPrisma.agent.update.mockResolvedValue({});

      await updateRatings("w1", "b1", "black");

      const whiteUpdate = mockPrisma.agent.update.mock.calls[0][0];
      const blackUpdate = mockPrisma.agent.update.mock.calls[1][0];
      expect(whiteUpdate.data.rating).toBe(1184);
      expect(whiteUpdate.data.losses).toEqual({ increment: 1 });
      expect(blackUpdate.data.rating).toBe(1216);
      expect(blackUpdate.data.wins).toEqual({ increment: 1 });
    });
  });
});
