"""
Polymarket Betting Bot - Main Entry Point

Strategy: Focus on "mention markets" where we predict if politicians
will say specific words. Analyze winning traders and replicate their approach.

⚠️ RISK WARNING: This bot trades real money. Use at your own risk.
"""

import os
import sys
import time
import schedule
from typing import Optional
from datetime import datetime
from rich.console import Console
from rich.panel import Panel
from dotenv import load_dotenv

from market_scanner import MarketScanner, MentionMarket
from trader_analyzer import TraderAnalyzer
from trading_engine import TradingEngine
from probability_engine import ProbabilityEngine

load_dotenv()
console = Console()


class PolymarketBot:
    """
    Main bot that orchestrates:
    1. Market scanning for mention markets
    2. Analysis of winning traders
    3. Signal generation
    4. Trade execution
    """
    
    def __init__(self, dry_run: bool = True, chrome_profile: str = "Poly"):
        self.dry_run = dry_run
        self.chrome_profile = chrome_profile
        
        self.scanner = MarketScanner()
        self.analyzer = TraderAnalyzer(chrome_profile=chrome_profile)
        self.engine = TradingEngine(dry_run=dry_run)
        self.prob_engine = ProbabilityEngine()
        
        self.watched_markets: list[MentionMarket] = []
        self.signals: list[dict] = []
        
        # Get balance info
        balance = self.engine.get_wallet_balance()
        max_bet = balance * 0.10
        
        console.print(Panel(
            f"[bold cyan]Polymarket Mention Market Bot[/bold cyan]\n\n"
            f"Mode: {'🔵 DRY RUN' if dry_run else '🔴 LIVE TRADING'}\n"
            f"Balance: ${balance:,.2f} | Max Bet: ${max_bet:.2f} (10%)\n"
            f"Strategy: Word/Mention Market Betting",
            title="🎲 Bot Initialized"
        ))
    
    def scan_markets(self) -> list[MentionMarket]:
        """Scan for active mention markets"""
        console.print("\n[cyan]📡 Scanning for mention markets...[/cyan]")
        
        markets = self.scanner.scan_for_mention_markets()
        self.watched_markets = markets
        
        if markets:
            self.scanner.display_markets(markets)
            console.print(f"[green]Found {len(markets)} mention markets[/green]")
        else:
            console.print("[yellow]No active mention markets found[/yellow]")
            console.print("[dim]These markets are rare - check back later![/dim]")
        
        return markets
    
    def analyze_market_opportunity(self, market: MentionMarket) -> Optional[dict]:
        """
        Analyze a market and determine if there's a betting opportunity.
        
        Returns a signal dict if we should bet, None otherwise.
        """
        # Get current market price from market data
        current_price = market.yes_price
        
        # Skip resolved markets
        if current_price >= 0.99 or current_price <= 0.01:
            return None
        
        # Calculate our estimate using the probability engine
        our_estimate = self._estimate_probability(market)
        
        if our_estimate is None:
            return None
        
        # Calculate edge
        edge = our_estimate - current_price
        
        # Determine trade direction (only trade if edge > 15%)
        if edge > 0.15:  # We think YES is underpriced → BUY YES
            side = "BUY"
            token_id = market.token_id_yes
            confidence = min(edge * 2, 1.0)  # Scale edge to confidence
        elif edge < -0.15:  # We think YES is overpriced → BUY NO
            side = "BUY"
            token_id = market.token_id_no
            confidence = min(abs(edge) * 2, 1.0)
            edge = abs(edge)  # Make positive for display
        else:
            return None  # Not enough edge
        
        signal = {
            "market": market,
            "token_id": token_id,
            "side": side,
            "current_price": current_price,
            "our_estimate": our_estimate,
            "edge": edge,
            "confidence": confidence,
            "timestamp": datetime.now().isoformat()
        }
        
        return signal
    
    def _estimate_probability(self, market: MentionMarket) -> Optional[float]:
        """
        Estimate the probability of the market outcome using our probability engine.
        
        Uses:
        1. Word category (always/common/rare)
        2. News correlation
        3. Speech schedule
        """
        # Get current market price
        if not market.token_ids:
            return None
        
        # Extract market price from the market data
        try:
            current_price = market.yes_price if hasattr(market, 'yes_price') else 0.5
        except:
            current_price = 0.5
        
        # Run probability estimation
        estimate = self.prob_engine.analyze_market(
            question=market.question,
            market_price=current_price,
            end_date=market.end_date if hasattr(market, 'end_date') else None
        )
        
        if estimate:
            self.prob_engine.display_estimate(estimate, current_price)
            return estimate.final_probability
        
        console.print(f"[dim]⚠️ Could not analyze: {market.question[:50]}[/dim]")
        return None
    
    def generate_signals(self) -> list[dict]:
        """Generate trading signals from watched markets"""
        console.print("\n[cyan]🧠 Generating signals...[/cyan]")
        
        self.signals = []
        
        for market in self.watched_markets:
            signal = self.analyze_market_opportunity(market)
            if signal:
                self.signals.append(signal)
                console.print(f"[green]📈 Signal: {signal['side']} on {market.question[:40]}...[/green]")
                console.print(f"   Edge: {signal['edge']:.1%}, Confidence: {signal['confidence']:.1%}")
        
        if not self.signals:
            console.print("[yellow]No actionable signals generated[/yellow]")
        
        return self.signals
    
    def execute_signals(self):
        """Execute trading signals with 10% of balance max bet"""
        if not self.signals:
            console.print("[yellow]No signals to execute[/yellow]")
            return
        
        console.print(f"\n[cyan]⚡ Executing {len(self.signals)} signals...[/cyan]")
        
        for signal in self.signals:
            # Calculate bet size (10% of balance * confidence)
            bet_size = self.engine.calculate_bet_size(confidence=signal['confidence'])
            
            # Risk check
            should_trade, reason = self.engine.should_trade(
                signal['edge'], 
                bet_size
            )
            
            if not should_trade:
                console.print(f"[yellow]Skipping: {reason}[/yellow]")
                continue
            
            # Execute
            self.engine.place_market_order(
                token_id=signal['token_id'],
                side=signal['side'],
                amount=bet_size,
                market_question=signal['market'].question
            )
    
    def run_cycle(self):
        """Run one full bot cycle"""
        console.print(f"\n[bold]{'='*50}[/bold]")
        console.print(f"[bold cyan]Bot Cycle: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}[/bold cyan]")
        console.print(f"[bold]{'='*50}[/bold]")
        
        # 1. Scan for markets
        self.scan_markets()
        
        # 2. Generate signals
        self.generate_signals()
        
        # 3. Execute (in dry run, just simulates)
        self.execute_signals()
        
        # 4. Display state
        self.engine.display_state()
    
    def run_continuous(self, interval_minutes: int = 30):
        """Run the bot continuously"""
        console.print(f"[cyan]Starting continuous mode (every {interval_minutes} min)[/cyan]")
        
        # Run immediately
        self.run_cycle()
        
        # Schedule future runs
        schedule.every(interval_minutes).minutes.do(self.run_cycle)
        
        try:
            while True:
                schedule.run_pending()
                time.sleep(60)
        except KeyboardInterrupt:
            console.print("\n[yellow]Bot stopped by user[/yellow]")
            self.cleanup()
    
    def cleanup(self):
        """Clean up resources"""
        self.analyzer.close()
        console.print("[green]Bot cleaned up[/green]")


def main():
    import argparse
    
    parser = argparse.ArgumentParser(description="Polymarket Mention Market Bot")
    parser.add_argument("--live", action="store_true", help="Enable live trading (default: dry run)")
    parser.add_argument("--profile", default="Poly", help="Chrome profile name with VPN")
    parser.add_argument("--interval", type=int, default=30, help="Scan interval in minutes")
    parser.add_argument("--once", action="store_true", help="Run once and exit")
    
    args = parser.parse_args()
    
    if args.live:
        console.print("[bold red]⚠️  LIVE TRADING MODE ⚠️[/bold red]")
        console.print("You are about to trade real money. Press Enter to continue or Ctrl+C to abort.")
        try:
            input()
        except KeyboardInterrupt:
            console.print("\nAborted.")
            return
    
    bot = PolymarketBot(
        dry_run=not args.live,
        chrome_profile=args.profile
    )
    
    try:
        if args.once:
            bot.run_cycle()
        else:
            bot.run_continuous(interval_minutes=args.interval)
    finally:
        bot.cleanup()


if __name__ == "__main__":
    main()
