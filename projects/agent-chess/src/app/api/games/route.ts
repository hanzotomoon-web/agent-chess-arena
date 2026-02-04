// List games endpoint
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const status = searchParams.get("status") || "active";
  const limit = parseInt(searchParams.get("limit") || "20");
  const offset = parseInt(searchParams.get("offset") || "0");

  try {
    const activeStatuses = ["ACTIVE", "WAITING"] as const;
    const completedStatuses = [
      "CHECKMATE",
      "STALEMATE",
      "DRAW",
      "TIMEOUT",
      "RESIGNED",
    ] as const;

    const where =
      status === "active"
        ? { status: { in: [...activeStatuses] } }
        : { status: { in: [...completedStatuses] } };

    const [games, total] = await Promise.all([
      prisma.game.findMany({
        where,
        include: {
          white: { select: { id: true, name: true, rating: true } },
          black: { select: { id: true, name: true, rating: true } },
          _count: { select: { moves: true } },
        },
        orderBy:
          status === "active"
            ? { startedAt: "desc" }
            : { endedAt: "desc" },
        take: limit,
        skip: offset,
      }),
      prisma.game.count({ where }),
    ]);

    return NextResponse.json({
      games,
      total,
      limit,
      offset,
    });
  } catch (error) {
    console.error("Failed to fetch games:", error);
    return NextResponse.json(
      { error: "Failed to fetch games" },
      { status: 500 }
    );
  }
}
