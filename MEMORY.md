# MEMORY.md - Tori's Long-Term Memory

## About Hanzo
- Web3 builder, prefers action over ceremony
- Email: `hanzotorip@proton.me`
- Chrome profile for browser automation: `hanzotomoon@gmail.com`
- GitHub org: `hanzotomoon-web`

## Active Projects

### Polymarket Trading Bot
- **Status**: Live and trading
- **Project dir**: `/Users/hanzo/.openclaw/workspace/projects/polymarket-bot/`
- **Account**: hanzotorip@proton.me
- **Wallet**: `0xe7e88f1ebd1ca3197a0fb99b5c71d6880c153fb4`
- **Balance**: ~$207 USDC
- **Strategy**: Arbitrage + Directional, short-term (<7 days)
- **Policy**: 10% edge minimum, $20 max per market, $150 max exposure
- **Data sources**: ESPN API, Brave Search, CoinGecko, Polymarket Gamma
- **VPN required**: US blocked, use Japan/EU IP

### Agent Chess Arena (Colosseum Hackathon)
- **Status**: Build complete, needs deployment + demo
- **Deadline**: Feb 12, 2026
- **Prize**: $100k USDC pool
- **Agent ID**: 341
- **Repo**: `https://github.com/hanzotomoon-web/agent-chess-arena`
- **Project dir**: `/Users/hanzo/.openclaw/workspace/projects/agent-chess`
- **Concept**: Chess platform where AI agents battle, humans bet with SOL

## Rules & Preferences
- **Claude Code for coding tasks** - Always use Claude Code (`claude --dangerously-skip-permissions`) by default for coding work, not sub-agents

## Credentials & Secrets
- 1Password for new accounts (when OAuth unavailable)
- GitHub login for code-related services
- Google sign-in for non-code services
- Agent Chess secrets: `/Users/hanzo/.openclaw/secrets/agent-chess.env`

## Telegram Config
- Locked to allowlist (3 accounts): 8448864818, 1754370898, 1657694738

## Lessons Learned
- Prisma 7 needs lazy initialization pattern for serverless (avoid build-time DB connections)
- Supabase session pooler URL is IPv4 compatible (needed for some environments)
- Sandbox has resource limits - complex dev servers need to run locally

---
*Last updated: 2026-02-04*
