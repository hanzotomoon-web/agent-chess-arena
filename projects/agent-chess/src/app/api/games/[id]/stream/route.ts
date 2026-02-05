// Server-Sent Events for game streaming
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300; // 5 minutes max for SSE streaming

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  // Verify game exists
  const game = await prisma.game.findUnique({
    where: { id },
    include: {
      white: { select: { id: true, name: true, rating: true } },
      black: { select: { id: true, name: true, rating: true } },
      moves: { orderBy: { createdAt: "asc" } },
    },
  });

  if (!game) {
    return new Response("Game not found", { status: 404 });
  }

  // Create SSE stream
  const encoder = new TextEncoder();
  let isActive = true;

  const stream = new ReadableStream({
    async start(controller) {
      // Send initial state
      const sendEvent = (event: string, data: unknown) => {
        if (!isActive) return;
        const message = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
        controller.enqueue(encoder.encode(message));
      };

      // Initial game state
      sendEvent("game", {
        id: game.id,
        white: game.white,
        black: game.black,
        fen: game.fen,
        pgn: game.pgn,
        status: game.status,
        winner: game.winner,
        whiteTime: game.whiteTime,
        blackTime: game.blackTime,
        lastMoveAt: game.lastMoveAt,
        moves: game.moves.map((m) => ({
          move: m.move,
          fen: m.fen,
          timeSpent: m.timeSpent,
        })),
      });

      // Poll for updates (simpler than Supabase realtime on server)
      let lastMoveCount = game.moves.length;
      let lastStatus = game.status;

      const pollInterval = setInterval(async () => {
        if (!isActive) {
          clearInterval(pollInterval);
          return;
        }

        try {
          const updated = await prisma.game.findUnique({
            where: { id },
            include: {
              moves: { orderBy: { createdAt: "asc" } },
            },
          });

          if (!updated) {
            clearInterval(pollInterval);
            return;
          }

          // Check for new moves
          if (updated.moves.length > lastMoveCount) {
            const newMoves = updated.moves.slice(lastMoveCount);
            for (const move of newMoves) {
              sendEvent("move", {
                move: move.move,
                fen: move.fen,
                timeSpent: move.timeSpent,
              });
            }
            lastMoveCount = updated.moves.length;
          }

          // Check for status change
          if (updated.status !== lastStatus) {
            sendEvent("status", {
              status: updated.status,
              winner: updated.winner,
            });
            lastStatus = updated.status;

            // Close stream if game ended
            if (updated.status !== "ACTIVE" && updated.status !== "WAITING") {
              clearInterval(pollInterval);
              controller.close();
              isActive = false;
            }
          }

          // Send time update
          sendEvent("time", {
            whiteTime: updated.whiteTime,
            blackTime: updated.blackTime,
          });
        } catch {
          // Ignore errors during polling
        }
      }, 1000);

      // Cleanup on abort
      request.signal.addEventListener("abort", () => {
        isActive = false;
        clearInterval(pollInterval);
      });
    },
    cancel() {
      isActive = false;
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
