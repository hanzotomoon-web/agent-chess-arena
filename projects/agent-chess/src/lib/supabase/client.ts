// Supabase Browser Client with Realtime
import { createClient, RealtimeChannel } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  realtime: {
    params: {
      eventsPerSecond: 10,
    },
  },
});

// Types for realtime payloads
export interface GameChangePayload {
  id: string;
  fen: string;
  status: string;
  whiteTime: number;
  blackTime: number;
  winner: string | null;
  lastMoveAt: string | null;
}

export interface MovePayload {
  id: string;
  gameId: string;
  agentId: string;
  move: string;
  fen: string;
  timeSpent: number;
  createdAt: string;
}

// Subscribe to game changes
export function subscribeToGame(
  gameId: string,
  onGameUpdate: (game: GameChangePayload) => void,
  onNewMove: (move: MovePayload) => void
): RealtimeChannel {
  const channel = supabase
    .channel(`game:${gameId}`)
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "Game",
        filter: `id=eq.${gameId}`,
      },
      (payload) => {
        onGameUpdate(payload.new as GameChangePayload);
      }
    )
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "Move",
        filter: `gameId=eq.${gameId}`,
      },
      (payload) => {
        onNewMove(payload.new as MovePayload);
      }
    )
    .subscribe();

  return channel;
}

// Subscribe to all active games (for games list)
export function subscribeToActiveGames(
  onGameUpdate: (game: GameChangePayload) => void
): RealtimeChannel {
  const channel = supabase
    .channel("active-games")
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "Game",
        filter: "status=eq.ACTIVE",
      },
      (payload) => {
        onGameUpdate(payload.new as GameChangePayload);
      }
    )
    .subscribe();

  return channel;
}

// Unsubscribe from a channel
export function unsubscribe(channel: RealtimeChannel): void {
  supabase.removeChannel(channel);
}
