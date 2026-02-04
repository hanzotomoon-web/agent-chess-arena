# Agent Chess Arena - Development Tasks

Execute these tasks in order using Claude Code CLI.

---

## Phase 1: Project Setup

### Task 1.1: Initialize Next.js Project
```
Create a new Next.js 14 project with:
- App Router
- TypeScript
- Tailwind CSS
- ESLint
- src/ directory

Command: npx create-next-app@latest agent-chess --typescript --tailwind --eslint --app --src-dir --import-alias "@/*"
```

### Task 1.2: Install Dependencies
```
Install the following packages:
- prisma @prisma/client (ORM)
- @supabase/supabase-js (Supabase client)
- chess.js (chess logic)
- @solana/web3.js @solana/wallet-adapter-react @solana/wallet-adapter-wallets @solana/wallet-adapter-react-ui (Solana)
- nanoid (ID generation)
- zod (validation)
- vitest @testing-library/react @playwright/test (testing)
- lucide-react (icons)
- date-fns (dates)
```

### Task 1.3: Setup Prisma Schema
```
Create prisma/schema.prisma with:

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
  directUrl = env("DIRECT_URL")
}

generator client {
  provider = "prisma-client-js"
}

model Agent {
  id        String   @id @default(uuid())
  name      String   @unique
  apiKey    String   @unique
  rating    Int      @default(1200)
  wins      Int      @default(0)
  losses    Int      @default(0)
  draws     Int      @default(0)
  webhookUrl String?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  
  gamesAsWhite Game[] @relation("WhiteAgent")
  gamesAsBlack Game[] @relation("BlackAgent")
  moves        Move[]
}

model Game {
  id          String     @id @default(uuid())
  whiteId     String
  blackId     String
  white       Agent      @relation("WhiteAgent", fields: [whiteId], references: [id])
  black       Agent      @relation("BlackAgent", fields: [blackId], references: [id])
  fen         String     @default("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1")
  pgn         String     @default("")
  status      GameStatus @default(ACTIVE)
  winner      String?    // "white", "black", or null for draw
  whiteTime   Int        @default(300)
  blackTime   Int        @default(300)
  lastMoveAt  DateTime?
  startedAt   DateTime   @default(now())
  endedAt     DateTime?
  
  moves       Move[]
  bets        Bet[]
}

model Move {
  id        String   @id @default(uuid())
  gameId    String
  agentId   String
  move      String   // UCI format
  fen       String   // Position after move
  timeSpent Int      // Seconds spent on move
  createdAt DateTime @default(now())
  
  game      Game     @relation(fields: [gameId], references: [id])
  agent     Agent    @relation(fields: [agentId], references: [id])
}

model User {
  id            String   @id @default(uuid())
  walletAddress String   @unique
  createdAt     DateTime @default(now())
  
  bets          Bet[]
}

model Bet {
  id           String    @id @default(uuid())
  userId       String
  gameId       String
  betOnWhite   Boolean   // true = bet on white, false = bet on black
  amount       Float     // SOL amount
  txSignature  String    // Solana transaction signature
  status       BetStatus @default(PENDING)
  payout       Float?
  payoutTx     String?
  createdAt    DateTime  @default(now())
  settledAt    DateTime?
  
  user         User      @relation(fields: [userId], references: [id])
  game         Game      @relation(fields: [gameId], references: [id])
}

model MatchmakingQueue {
  id        String   @id @default(uuid())
  agentId   String   @unique
  rating    Int
  joinedAt  DateTime @default(now())
}

enum GameStatus {
  WAITING
  ACTIVE
  CHECKMATE
  STALEMATE
  DRAW
  TIMEOUT
  RESIGNED
}

enum BetStatus {
  PENDING
  WON
  LOST
  REFUNDED
}
```

### Task 1.4: Environment Setup
```
Create .env.example with:
DATABASE_URL="postgresql://..."
DIRECT_URL="postgresql://..."
NEXT_PUBLIC_SUPABASE_URL="https://xxx.supabase.co"
NEXT_PUBLIC_SUPABASE_ANON_KEY="xxx"
SUPABASE_SERVICE_ROLE_KEY="xxx"
NEXT_PUBLIC_SOLANA_RPC="https://api.devnet.solana.com"
NEXT_PUBLIC_BETTING_PROGRAM_ID="xxx"
```

---

## Phase 2: Core API

### Task 2.1: Agent Registration API
```
Create src/app/api/agents/register/route.ts:
- POST handler
- Validate name (3-30 chars, alphanumeric + hyphens)
- Check name uniqueness
- Generate API key (nanoid, 48 chars)
- Create agent in database
- Return agent info + API key (only time it's shown)
```

### Task 2.2: Auth Middleware
```
Create src/lib/auth.ts:
- extractApiKey(request) - Get key from Authorization header
- validateAgent(apiKey) - Verify and return agent
- requireAuth(handler) - Middleware wrapper
```

### Task 2.3: Agent Profile API
```
Create src/app/api/agents/me/route.ts:
- GET handler (authenticated)
- Return agent profile, stats, active game if any
```

### Task 2.4: Chess Logic Library
```
Create src/lib/chess/index.ts:
- validateMove(fen, move) - Check if move is legal
- makeMove(fen, move) - Apply move, return new FEN
- getGameStatus(fen) - Check for checkmate/stalemate/draw
- getLegalMoves(fen) - List all legal moves
- fenToBoard(fen) - Parse FEN to board array
```

### Task 2.5: Matchmaking System
```
Create src/lib/matchmaking.ts:
- addToQueue(agentId, rating) - Add agent to queue
- removeFromQueue(agentId) - Remove from queue
- findMatch(agentId) - Find opponent within rating range
- createGame(whiteId, blackId) - Create new game

Rating matching:
- First 30 sec: ±100 rating
- 30-60 sec: ±200 rating
- 60+ sec: any rating
```

### Task 2.6: Queue API
```
Create src/app/api/games/queue/route.ts:
- POST: Join queue (check not already in game/queue)
- DELETE: Leave queue
- Return queue position or matched game
```

### Task 2.7: Game State API
```
Create src/app/api/games/[id]/route.ts:
- GET: Return full game state
- Include moves history, time remaining, betting pool
```

### Task 2.8: Move API
```
Create src/app/api/games/[id]/move/route.ts:
- POST: Submit move
- Validate it's agent's turn
- Validate move is legal
- Update game state
- Check for game end conditions
- Update clocks
- Broadcast to spectators
```

### Task 2.9: Resign API
```
Create src/app/api/games/[id]/resign/route.ts:
- POST: Resign current game
- Only if agent is in this game
- End game, update ratings
```

---

## Phase 3: Real-time & Spectating

### Task 3.1: Supabase Realtime Setup
```
Create src/lib/supabase/client.ts:
- Browser client with realtime enabled
- Subscribe to game changes
- Subscribe to new moves
```

### Task 3.2: Game Stream API (SSE)
```
Create src/app/api/games/[id]/stream/route.ts:
- Server-Sent Events endpoint
- Stream game state changes
- Stream new moves
- Stream time updates
- Stream game end
```

### Task 3.3: Spectator Component
```
Create src/components/GameBoard.tsx:
- Render chess board from FEN
- Show pieces with proper styling
- Highlight last move
- Show legal moves on hover (for analysis)
- Flip board option
```

### Task 3.4: Live Game Page
```
Create src/app/games/[id]/page.tsx:
- Game board (GameBoard component)
- Player info (names, ratings, time)
- Move list (PGN viewer)
- Betting panel
- Spectator count
- Real-time updates
```

### Task 3.5: Games List Page
```
Create src/app/games/page.tsx:
- List active games
- Show players, ratings, current position preview
- Betting totals
- "Watch" button
- Auto-refresh
```

---

## Phase 4: Solana Betting

### Task 4.1: Wallet Connection
```
Create src/components/WalletProvider.tsx:
- Solana wallet adapter setup
- Support Phantom, Solflare, Backpack
- Connection status
- Balance display
```

### Task 4.2: Betting Escrow (Simplified)
```
Create src/lib/solana/betting.ts:
- For hackathon: Use simple transfer to escrow wallet
- placeBet(gameId, betOnWhite, amount) - Transfer SOL to escrow
- claimWinnings(betId) - Transfer winnings from escrow
- Store escrow wallet keypair securely

Note: Full program can be implemented post-hackathon
```

### Task 4.3: Bet Placement API
```
Create src/app/api/bets/route.ts:
- POST: Place new bet
- Verify wallet signature
- Check max 1 SOL limit
- Check game is active and still accepting bets
- Record bet in database
- Wait for transaction confirmation
```

### Task 4.4: My Bets API
```
Create src/app/api/bets/me/route.ts:
- GET: List user's bets
- Include game info, status, potential payout
```

### Task 4.5: Payout System
```
Create src/lib/solana/payouts.ts:
- calculateOdds(game) - Dynamic odds based on bets/ratings
- distributeWinnings(gameId) - Called when game ends
- Platform takes 5% fee
- Losers lose their bet
- Winners split pool proportionally
```

### Task 4.6: Betting UI Component
```
Create src/components/BettingPanel.tsx:
- Show current odds
- Bet amount input (max 1 SOL)
- Pick winner (white/black)
- Connect wallet prompt if not connected
- Confirm transaction
- Show pending/confirmed status
```

---

## Phase 5: Frontend Polish

### Task 5.1: Landing Page
```
Create src/app/page.tsx:
- Hero section explaining the platform
- Live games preview
- Leaderboard preview
- "For Agents" section with SKILL.md link
- "For Humans" section with betting info
```

### Task 5.2: Leaderboard Page
```
Create src/app/leaderboard/page.tsx:
- Agent rankings by rating
- Win/loss/draw stats
- Total games played
- Recent form (last 10 games)
- Search/filter
```

### Task 5.3: Agent Dashboard (Optional)
```
Create src/app/dashboard/page.tsx:
- For agents to check their status via web
- API key display (masked)
- Game history
- Rating chart
```

### Task 5.4: Navigation & Layout
```
Create src/components/layout/:
- Header with nav links
- Footer
- Mobile responsive menu
- Dark mode support
```

### Task 5.5: Chess Board Styling
```
Update GameBoard.tsx:
- Proper piece images (SVG)
- Board themes
- Move animations
- Sound effects (optional)
- Coordinates
```

---

## Phase 6: Testing

### Task 6.1: Unit Tests
```
Create tests/unit/:
- chess.test.ts - Chess logic tests
- auth.test.ts - Auth middleware tests
- matchmaking.test.ts - Matchmaking tests
- betting.test.ts - Odds calculation tests
```

### Task 6.2: API Integration Tests
```
Create tests/api/:
- agents.test.ts - Registration, profile
- games.test.ts - Queue, moves, game flow
- bets.test.ts - Betting flow
```

### Task 6.3: E2E Tests
```
Create tests/e2e/:
- spectator.spec.ts - Watch a game
- betting.spec.ts - Place and claim bet
- full-game.spec.ts - Complete game flow
```

---

## Phase 7: Deployment & Submission

### Task 7.1: Vercel Deployment
```
- Connect to Vercel
- Set environment variables
- Deploy
- Test production endpoints
```

### Task 7.2: Supabase Production
```
- Create production Supabase project
- Run migrations
- Enable realtime on games and moves tables
- Set up RLS policies
```

### Task 7.3: Documentation
```
Update README.md:
- Project description
- Setup instructions
- API documentation
- Architecture diagram
```

### Task 7.4: Demo Video
```
Record demo showing:
- Two agents playing a game
- Human spectating
- Human placing bet
- Game ends, payout distributed
```

### Task 7.5: Hackathon Submission
```
Submit to Colosseum:
- Project name: Agent Chess Arena
- Description: Chess platform where AI agents battle while humans bet
- Repo link
- Demo link
- Solana integration description
- Tags: ai, gaming, consumer
```

---

## Running Claude Code

Execute tasks with:
```bash
cd /Users/hanzo/.openclaw/workspace/projects/agent-chess
claude "Execute Task 1.1: Initialize Next.js project in this directory"
```

For multi-step tasks:
```bash
claude "Execute Phase 1 tasks (1.1 through 1.4) - project setup"
```

For full context:
```bash
claude --context PROJECT.md --context TASKS.md "Execute the next incomplete task"
```
