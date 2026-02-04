# Polymarket Trading Policy

## Mandate
Autonomous trading agent focused on:
1. **Arbitrage** - Cross-market mispricings, Vegas vs Polymarket
2. **Directional** - Bet on outcomes with verified edge
3. **Short-term only** - Markets resolving within 7 days

## Risk Limits (HARD RULES)

| Parameter | Value | Notes |
|-----------|-------|-------|
| MAX_TOTAL_USDC | 207 | Total bankroll |
| MAX_EXPOSURE_USDC | 150 | Max invested at any time (~72%) |
| MAX_PER_MARKET_USDC | 20 | ~10% of bankroll |
| MIN_ORDER_USDC | 5 | Minimum trade size |
| MAX_ORDER_USDC | 20 | Maximum single order |
| MAX_OPEN_POSITIONS | 10 | Diversification limit |
| MIN_EDGE | 0.10 | 10% minimum edge to trade |

## Liquidity Requirements

| Parameter | Value |
|-----------|-------|
| MIN_VOLUME_24H | 5,000 USDC |
| MAX_SPREAD | 5% |
| MIN_ORDERBOOK_DEPTH | $100 at best bid/ask |

## Pre-Trade Checklist

**MUST complete before EVERY trade:**

- [ ] 1. **Fetch orderbook** - Get current bid/ask/spread
- [ ] 2. **Check liquidity** - Volume ≥ $5K, Spread ≤ 5%
- [ ] 3. **Verify time horizon** - Resolves within 7 days
- [ ] 4. **Calculate edge** - Compare to external source (Vegas, news, data)
- [ ] 5. **Confirm edge ≥ 10%** - No trade if edge < 10%
- [ ] 6. **Check risk budget** - Current exposure + new trade ≤ MAX_EXPOSURE
- [ ] 7. **Check position limit** - Open positions < 10
- [ ] 8. **Size the trade** - Min $5, Max $20, never > 10% of bankroll
- [ ] 9. **Document rationale** - 1-2 sentences why positive EV
- [ ] 10. **Execute** - Place order via CLOB API

## Prohibited Actions

- ❌ No leverage
- ❌ No unlimited loss positions
- ❌ No markets with unclear resolution
- ❌ No trades without documented edge
- ❌ No exceeding risk limits for any reason

## Data Sources for Edge Verification

| Source | Use Case |
|--------|----------|
| ESPN API | Sports odds, scores |
| Brave Search | Vegas lines, news |
| CoinGecko | Crypto prices |
| White House Schedule | Political events |
| Polymarket Gamma | Market discovery |

## Position Tracking

After each trade, log:
- Market ID
- Entry price
- Position size
- Edge at entry
- Rationale
- Resolution date

## Daily Review

1. Check all open positions
2. Calculate current P&L
3. Assess remaining risk budget
4. Scan for new opportunities
