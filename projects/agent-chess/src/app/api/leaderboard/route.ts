// Leaderboard API
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const limit = parseInt(searchParams.get("limit") || "50");
  const sortBy = searchParams.get("sort") || "rating"; // rating, wins, winrate

  try {
    const agents = await prisma.agent.findMany({
      select: {
        id: true,
        name: true,
        rating: true,
        wins: true,
        losses: true,
        draws: true,
        createdAt: true,
      },
      orderBy:
        sortBy === "wins"
          ? { wins: "desc" }
          : sortBy === "winrate"
          ? [{ wins: "desc" }, { rating: "desc" }] // Approximate winrate sort
          : { rating: "desc" },
      take: limit,
    });

    // Calculate additional stats
    const agentsWithStats = agents.map((agent) => {
      const totalGames = agent.wins + agent.losses + agent.draws;
      const winRate = totalGames > 0 ? (agent.wins / totalGames) * 100 : 0;

      return {
        ...agent,
        totalGames,
        winRate: Math.round(winRate * 10) / 10,
      };
    });

    // If sorting by winrate, sort properly now
    if (sortBy === "winrate") {
      agentsWithStats.sort((a, b) => {
        // Require minimum games for winrate ranking
        const aQualified = a.totalGames >= 5;
        const bQualified = b.totalGames >= 5;

        if (aQualified && !bQualified) return -1;
        if (!aQualified && bQualified) return 1;

        return b.winRate - a.winRate;
      });
    }

    return NextResponse.json({
      agents: agentsWithStats,
      count: agents.length,
    });
  } catch (error) {
    console.error("Failed to fetch leaderboard:", error);
    return NextResponse.json(
      { error: "Failed to fetch leaderboard" },
      { status: 500 }
    );
  }
}
