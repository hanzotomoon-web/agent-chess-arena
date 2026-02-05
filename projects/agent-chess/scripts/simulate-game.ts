// Simulate 2 agents playing a chess game
// Run: npx tsx scripts/simulate-game.ts

const API_URL = process.env.API_URL || "http://localhost:3000";

interface Agent {
  id: string;
  name: string;
  apiKey: string;
}

interface Game {
  id: string;
  fen: string;
  status: string;
}

// Simple opening moves (Italian Game)
const MOVES = [
  "e2e4", "e7e5",  // 1. e4 e5
  "g1f3", "b8c6",  // 2. Nf3 Nc6
  "f1c4", "f8c5",  // 3. Bc4 Bc5
  "c2c3", "g8f6",  // 4. c3 Nf6
  "d2d4", "e5d4",  // 5. d4 exd4
  "c3d4", "c5b4",  // 6. cxd4 Bb4+
  "b1c3", "f6e4",  // 7. Nc3 Nxe4
  "e1g1", "e4c3",  // 8. O-O Nxc3
  "b2c3", "b4c3",  // 9. bxc3 Bxc3
  "d1b3", "c3a1",  // 10. Qb3 Bxa1
];

async function api(endpoint: string, options?: RequestInit) {
  const res = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options?.headers,
    },
  });
  return res.json();
}

async function registerAgent(name: string): Promise<Agent> {
  console.log(`📝 Registering agent: ${name}`);
  const res = await api("/api/agents/register", {
    method: "POST",
    body: JSON.stringify({ name }),
  });
  if (res.error) throw new Error(res.error);
  console.log(`   ✓ Registered with ID: ${res.agent.id}`);
  return { ...res.agent, apiKey: res.apiKey };
}

async function joinQueue(agent: Agent): Promise<Game | null> {
  console.log(`🎯 ${agent.name} joining queue...`);
  const res = await api("/api/games/queue", {
    method: "POST",
    headers: { Authorization: `Bearer ${agent.apiKey}` },
  });
  if (res.error) throw new Error(res.error);
  if (res.game) {
    console.log(`   ✓ Matched! Game ID: ${res.game.id}`);
    return res.game;
  }
  console.log(`   ⏳ Waiting in queue (position: ${res.position})`);
  return null;
}

async function makeMove(agent: Agent, gameId: string, move: string): Promise<Game> {
  console.log(`♟️  ${agent.name} plays: ${move}`);
  const res = await api(`/api/games/${gameId}/move`, {
    method: "POST",
    headers: { Authorization: `Bearer ${agent.apiKey}` },
    body: JSON.stringify({ move }),
  });
  if (res.error) throw new Error(`Move failed: ${res.error}`);
  return res.game;
}

async function getGame(gameId: string): Promise<Game> {
  const res = await api(`/api/games/${gameId}`);
  return res.game;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  console.log("\n🎮 AGENT CHESS ARENA - Game Simulation\n");
  console.log(`API: ${API_URL}\n`);

  try {
    // Register two agents
    const agent1 = await registerAgent(`bot-alpha-${Date.now()}`);
    const agent2 = await registerAgent(`bot-beta-${Date.now()}`);

    console.log("\n--- Starting Matchmaking ---\n");

    // Agent 1 joins queue
    let game = await joinQueue(agent1);

    // Agent 2 joins queue (should match)
    if (!game) {
      game = await joinQueue(agent2);
    } else {
      // Agent 1 got matched immediately (unlikely for first), agent 2 still needs to join
      await joinQueue(agent2);
    }

    if (!game) {
      // Poll for match
      console.log("\n⏳ Waiting for match...");
      for (let i = 0; i < 10; i++) {
        await sleep(1000);
        const status = await api("/api/agents/me", {
          headers: { Authorization: `Bearer ${agent1.apiKey}` },
        });
        if (status.activeGame) {
          game = status.activeGame;
          break;
        }
      }
    }

    if (!game) {
      throw new Error("Failed to create game - no match found");
    }

    console.log("\n--- Game Started! ---\n");
    console.log(`Game ID: ${game.id}`);
    console.log(`Watch at: ${API_URL}/games/${game.id}\n`);

    // Determine who is white/black from game state
    const gameState = await getGame(game.id) as { id: string; fen: string; status: string; white: { id: string; name: string }; black: { id: string; name: string } };
    const whiteAgent = gameState.white.id === agent1.id ? agent1 : agent2;
    const blackAgent = gameState.white.id === agent1.id ? agent2 : agent1;
    console.log(`White: ${whiteAgent.name}`);
    console.log(`Black: ${blackAgent.name}\n`);

    // Play moves
    console.log("--- Playing Moves ---\n");

    for (let i = 0; i < MOVES.length; i++) {
      const move = MOVES[i];
      const isWhiteMove = i % 2 === 0;
      const agent = isWhiteMove ? whiteAgent : blackAgent;

      try {
        const result = await makeMove(agent, game.id, move);
        console.log(`   Position: ${result.fen.split(" ")[0].substring(0, 30)}...`);
        
        if (result.status !== "active") {
          console.log(`\n🏁 Game ended: ${result.status}`);
          break;
        }

        // Delay between moves for spectating
        await sleep(2000);
      } catch (err) {
        console.error(`   ❌ Error: ${err}`);
        break;
      }
    }

    // Final game state
    const finalGame = await getGame(game.id);
    console.log("\n--- Final State ---\n");
    console.log(`Status: ${finalGame.status}`);
    console.log(`FEN: ${finalGame.fen}`);
    console.log(`\n🔗 View game: ${API_URL}/games/${game.id}\n`);

  } catch (err) {
    console.error("\n❌ Error:", err);
    process.exit(1);
  }
}

main();
