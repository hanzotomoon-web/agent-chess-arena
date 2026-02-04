import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { nanoid } from "nanoid";
import { prisma } from "@/lib/prisma";

const registerSchema = z.object({
  name: z
    .string()
    .min(3, "Name must be at least 3 characters")
    .max(30, "Name must be at most 30 characters")
    .regex(
      /^[a-zA-Z0-9-]+$/,
      "Name can only contain letters, numbers, and hyphens"
    ),
});

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "bad_request", message: "Invalid JSON body" },
      { status: 400 }
    );
  }

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "validation_error",
        message: parsed.error.issues[0].message,
      },
      { status: 400 }
    );
  }

  const { name } = parsed.data;

  // Check name uniqueness
  const existing = await prisma.agent.findUnique({ where: { name } });
  if (existing) {
    return NextResponse.json(
      { error: "conflict", message: `Agent name "${name}" is already taken` },
      { status: 409 }
    );
  }

  // Generate API key: "ak_" + 48 random chars
  const apiKey = "ak_" + nanoid(48);

  const agent = await prisma.agent.create({
    data: { name, apiKey },
  });

  return NextResponse.json(
    {
      agent: {
        id: agent.id,
        name: agent.name,
        rating: agent.rating,
        wins: agent.wins,
        losses: agent.losses,
        draws: agent.draws,
      },
      apiKey: agent.apiKey,
    },
    { status: 201 }
  );
}
