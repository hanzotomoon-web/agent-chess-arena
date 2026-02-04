# 🎲 Polymarket Mention Market Bot

A Python bot that finds and trades "mention markets" on Polymarket — betting on whether politicians will say specific words.

## 💡 Strategy

Based on analysis of @DREAMBIGx (a trader with **80% win rate** and **$23k/month** profit):

1. **Find mention markets** — Markets like "Will Trump say 'China' in his speech?"
2. **Analyze speech patterns** — Politicians are predictable in their word choices
3. **Bet on patterns** — Not predicting the future, predicting behavior
4. **Manage risk** — Small bets, high frequency

## ⚠️ Warnings

1. **Legal Risk**: Polymarket is restricted in the US. Using a VPN may violate their ToS.
2. **Financial Risk**: You can lose money. This is speculation.
3. **No Guarantees**: Past performance ≠ future results. The 80% win rate claim is from one trader.

## 🚀 Quick Start

### 1. Setup Environment

```bash
cd /Users/hanzo/.openclaw/workspace/projects/polymarket-bot

# Create virtual environment
python3 -m venv venv
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Copy and configure env
cp .env.example .env
# Edit .env with your wallet keys
```

### 2. Configure Chrome Profile

The bot uses a Chrome profile called "Poly" that should have:
- VPN extension active and connected
- Logged into Polymarket
- Wallet connected

### 3. Run the Bot

```bash
# Dry run mode (recommended for testing)
python src/bot.py --once

# Continuous scanning (dry run)
python src/bot.py --interval 30

# LIVE TRADING (use with caution!)
python src/bot.py --live --once
```

## 📁 Project Structure

```
polymarket-bot/
├── src/
│   ├── bot.py              # Main bot orchestrator
│   ├── market_scanner.py   # Find mention markets (Events API)
│   ├── trader_analyzer.py  # Study winning traders
│   ├── copy_trader.py      # Copy trade smart traders
│   └── trading_engine.py   # Execute trades
├── config/
├── data/
├── scripts/
├── requirements.txt
├── .env.example
└── README.md
```

## 🎯 Copy Trading

Follow and copy successful traders like @DREAMBIGx:

```bash
# View trader stats and recent activity
python src/copy_trader.py -t DREAMBIGx

# Monitor continuously (alerts on new trades)
python src/copy_trader.py -t DREAMBIGx --monitor --interval 5

# Add multiple traders
python src/copy_trader.py -t DREAMBIGx -t AnotherTrader --monitor
```

**@DREAMBIGx Stats (verified):**
- P&L (Month): $23,443
- 595 predictions
- Active in mention markets AND tech/geopolitics

## 🔧 Components

### Market Scanner
- Fetches markets from Polymarket's Gamma API
- Filters for "mention" keywords (say, mention, word, speech, etc.)
- Identifies which politician/figure and which word

### Trader Analyzer
- Scrapes profiles of successful traders
- Analyzes their trading patterns
- Identifies which market types they focus on

### Trading Engine
- Uses official `py-clob-client` library
- Supports market and limit orders
- Includes risk management (max bet, daily loss limit, min edge)

## 🎯 TODO: Implement Your Edge

The bot framework is ready, but you need to implement the **probability estimation** — this is where the alpha comes from:

```python
# In bot.py, implement _estimate_probability():
def _estimate_probability(self, market: MentionMarket) -> Optional[float]:
    """
    Your edge goes here:
    1. Track politician speech transcripts
    2. Build word frequency models
    3. Check for upcoming events (speeches, conferences)
    4. Analyze context clues
    """
    pass
```

Ideas for edge:
- **C-SPAN API** — Get speech transcripts
- **Twitter/X tracking** — Politicians tweet before speeches
- **Event calendars** — Press conferences, State of Union, etc.
- **LLM analysis** — Ask Claude/GPT to predict likelihood

## 📊 API Reference

### Gamma API (Markets)
```
GET https://gamma-api.polymarket.com/markets
GET https://gamma-api.polymarket.com/markets?active=true&closed=false
```

### CLOB API (Trading)
```
Host: https://clob.polymarket.com
Chain: Polygon (137)
Docs: https://github.com/Polymarket/py-clob-client
```

## 🛡️ Risk Management

Default settings (adjust in `.env`):
- `MAX_BET_SIZE=100` — Max $100 per bet
- `DAILY_LOSS_LIMIT=500` — Stop if down $500/day
- `MIN_EDGE=0.15` — Require 15%+ edge to trade

## 📜 License

For educational purposes only. Use at your own risk.

---

*"Do not work harder. Find where the game is broken." — @browomo*
