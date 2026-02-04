# HEARTBEAT.md - Polymarket Monitoring

## On Each Heartbeat

1. **Check Polymarket positions** - Run `python3 /Users/hanzo/.openclaw/workspace/projects/polymarket-bot/check_portfolio.py`
   - If any position has 50%+ gain, SELL it
   - Report P&L changes

2. **Search for NEW betting opportunities** - ALWAYS do this:
   - Scan Polymarket for short-term markets (<7 days)
   - Look for: sports (NBA/NHL/NFL), high-prob bonds (88-96%), mention markets
   - Compare to ESPN odds for sports arbitrage (need 1.5%+ edge)
   - Place bets on good opportunities ($20-50 per bet, max $400 total exposure)
   - Use the py-clob-client to execute trades

3. **Scan news** (every 2-3 heartbeats) - Run `python3 /Users/hanzo/.openclaw/workspace/projects/polymarket-bot/src/news_monitor.py`
   - Check for Trump mentions of "transgender" (we have YES position)
   - Check for breaking news affecting our positions
   - Alert on market-moving events

4. **Check game results** (if games were today)
   - NBA: Kings vs Grizzlies, Knicks vs Nuggets, Wolves vs Raptors
   - NHL: Utah vs Red Wings, Panthers vs Bruins, Wild vs Predators

## Current Positions to Monitor
- NBA bets (resolve tonight)
- NHL bets (resolve tonight)  
- Trump "Transgender" YES (resolve Feb 8)
- Elon tweets 280-299 NO (resolve tomorrow)
- Patriots Super Bowl YES (resolve Feb 8)

## Rules
- Only alert if something actionable (20%+ gain, breaking news, game results)
- Don't spam updates if nothing changed
- Track last check times in `/tmp/heartbeat_state.json`
