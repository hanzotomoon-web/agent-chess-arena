// Register an agent for a tournament
import { NextRequest, NextResponse } from "next/server";
import { registerAgent } from "@/lib/tournament";
import { prisma } from "@/lib/prisma";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: tournamentId } = await params;
    const apiKey = request.headers.get("x-api-key");

    if (!apiKey) {
      return NextResponse.json(
        { error: "API key required" },
        { status: 401 }
      );
    }

    // Verify agent
    const agent = await prisma.agent.findUnique({ where: { apiKey } });
    if (!agent) {
      return NextResponse.json(
        { error: "Invalid API key" },
        { status: 401 }
      );
    }

    const entry = await registerAgent(tournamentId, agent.id);

    return NextResponse.json({
      message: "Successfully registered",
      entry,
    });
  } catch (error) {
    console.error("Failed to register:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Registration failed" },
      { status: 400 }
    );
  }
}
