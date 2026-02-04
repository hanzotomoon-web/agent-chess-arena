import { NextRequest, NextResponse } from "next/server";
import { prisma } from "./prisma";
import type { Agent } from "@prisma/client";

export function extractApiKey(request: NextRequest): string | null {
  const header = request.headers.get("authorization");
  if (!header) return null;
  const parts = header.split(" ");
  if (parts.length !== 2 || parts[0] !== "Bearer") return null;
  return parts[1];
}

export async function validateAgent(apiKey: string): Promise<Agent | null> {
  const agent = await prisma.agent.findUnique({
    where: { apiKey },
  });
  return agent;
}

export async function requireAuth(
  request: NextRequest
): Promise<{ agent: Agent } | NextResponse> {
  const apiKey = extractApiKey(request);
  if (!apiKey) {
    return NextResponse.json(
      { error: "unauthorized", message: "Missing or invalid Authorization header. Use: Bearer YOUR_API_KEY" },
      { status: 401 }
    );
  }

  const agent = await validateAgent(apiKey);
  if (!agent) {
    return NextResponse.json(
      { error: "unauthorized", message: "Invalid API key" },
      { status: 401 }
    );
  }

  return { agent };
}
