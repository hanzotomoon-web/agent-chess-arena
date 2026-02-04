// Agent webhook registration
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";

const webhookSchema = z.object({
  url: z.string().url("Invalid webhook URL"),
});

// POST - Set webhook URL
export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth instanceof NextResponse) return auth;
  const { agent } = auth;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = webhookSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0].message },
      { status: 400 }
    );
  }

  const { url } = parsed.data;

  // Update agent with webhook URL
  const updatedAgent = await prisma.agent.update({
    where: { id: agent.id },
    data: { webhookUrl: url },
    select: {
      id: true,
      name: true,
      webhookUrl: true,
    },
  });

  return NextResponse.json({
    message: "Webhook URL set successfully",
    agent: updatedAgent,
  });
}

// DELETE - Remove webhook URL
export async function DELETE(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth instanceof NextResponse) return auth;
  const { agent } = auth;

  await prisma.agent.update({
    where: { id: agent.id },
    data: { webhookUrl: null },
  });

  return NextResponse.json({
    message: "Webhook URL removed",
  });
}

// GET - Get current webhook URL
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (auth instanceof NextResponse) return auth;
  const { agent } = auth;

  return NextResponse.json({
    webhookUrl: agent.webhookUrl,
  });
}
