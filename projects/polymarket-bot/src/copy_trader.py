"""
Copy Trader - Follow and copy successful Polymarket traders

Strategy: Monitor top traders' activity and mirror their positions.
Uses browser scraping since Polymarket doesn't expose a public API for user activity.
"""

import os
import re
import json
import time
from typing import List, Dict, Optional, Set
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from rich.console import Console
from rich.table import Table
from rich.panel import Panel
from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
from webdriver_manager.chrome import ChromeDriverManager
from bs4 import BeautifulSoup

console = Console()


@dataclass
class Trade:
    """A single trade from a tracked trader"""
    trader: str
    trade_type: str  # "Buy" or "Sell"
    market_question: str
    market_url: str
    outcome: str  # "Yes" or "No"
    price: float
    shares: float
    amount: float
    timestamp: str
    tx_hash: Optional[str] = None
    
    @property
    def id(self) -> str:
        """Unique identifier for this trade"""
        return f"{self.trader}:{self.tx_hash or self.timestamp}"


@dataclass
class TrackedTrader:
    """A trader we're following"""
    username: str
    address: Optional[str] = None
    pnl_month: float = 0
    positions_value: float = 0
    biggest_win: float = 0
    predictions: int = 0
    last_checked: Optional[str] = None
    recent_trades: List[Trade] = field(default_factory=list)


class CopyTrader:
    """Monitor and copy successful traders"""
    
    # Default traders to follow
    DEFAULT_TRADERS = [
        "DREAMBIGx",  # $23k/month, 80% win rate on mention markets
    ]
    
    def __init__(self, chrome_profile: str = "Poly"):
        self.chrome_profile = chrome_profile
        self.driver = None
        self.tracked_traders: Dict[str, TrackedTrader] = {}
        self.seen_trades: Set[str] = set()
        self.new_trades: List[Trade] = []
        
        # Initialize with default traders
        for username in self.DEFAULT_TRADERS:
            self.tracked_traders[username] = TrackedTrader(username=username)
    
    def add_trader(self, username: str):
        """Add a trader to follow"""
        if username not in self.tracked_traders:
            self.tracked_traders[username] = TrackedTrader(username=username)
            console.print(f"[green]Now following @{username}[/green]")
    
    def remove_trader(self, username: str):
        """Stop following a trader"""
        if username in self.tracked_traders:
            del self.tracked_traders[username]
            console.print(f"[yellow]Stopped following @{username}[/yellow]")
    
    def _get_driver(self) -> webdriver.Chrome:
        """Get Chrome driver with the configured profile"""
        if self.driver:
            return self.driver
        
        options = Options()
        home = os.path.expanduser("~")
        profile_path = f"{home}/Library/Application Support/Google/Chrome"
        
        options.add_argument(f"--user-data-dir={profile_path}")
        options.add_argument(f"--profile-directory={self.chrome_profile}")
        options.add_argument("--no-sandbox")
        options.add_argument("--disable-dev-shm-usage")
        # Run headless for monitoring
        # options.add_argument("--headless=new")
        
        service = Service(ChromeDriverManager().install())
        self.driver = webdriver.Chrome(service=service, options=options)
        return self.driver
    
    def scrape_trader_profile(self, username: str) -> Optional[TrackedTrader]:
        """Scrape a trader's profile and recent activity"""
        console.print(f"[cyan]Fetching @{username}...[/cyan]")
        
        try:
            driver = self._get_driver()
            url = f"https://polymarket.com/@{username}"
            driver.get(url)
            time.sleep(3)
            
            # Parse the page
            soup = BeautifulSoup(driver.page_source, 'html.parser')
            
            trader = self.tracked_traders.get(username, TrackedTrader(username=username))
            trader.last_checked = datetime.now().isoformat()
            
            # Extract stats from page text
            page_text = soup.get_text()
            
            # Parse P&L
            pnl_match = re.search(r'\$\s*([\d,]+(?:\.\d+)?)\s*Past Month', page_text)
            if pnl_match:
                trader.pnl_month = float(pnl_match.group(1).replace(',', ''))
            
            # Parse positions value
            pos_match = re.search(r'Positions Value\s*\$?([\d,]+(?:\.\d+)?k?)', page_text)
            if pos_match:
                val = pos_match.group(1).replace(',', '')
                if val.endswith('k'):
                    trader.positions_value = float(val[:-1]) * 1000
                else:
                    trader.positions_value = float(val)
            
            # Parse predictions count
            pred_match = re.search(r'Predictions\s*(\d+)', page_text)
            if pred_match:
                trader.predictions = int(pred_match.group(1))
            
            # Click Activity tab
            try:
                activity_tab = driver.find_element(By.XPATH, "//button[contains(text(), 'Activity')] | //div[contains(@role, 'tab') and contains(., 'Activity')]")
                activity_tab.click()
                time.sleep(2)
            except:
                pass
            
            # Re-parse after clicking Activity
            soup = BeautifulSoup(driver.page_source, 'html.parser')
            
            # Parse recent trades
            trader.recent_trades = self._parse_activity(soup, username)
            
            self.tracked_traders[username] = trader
            return trader
            
        except Exception as e:
            console.print(f"[red]Error scraping @{username}: {e}[/red]")
            return None
    
    def _parse_activity(self, soup: BeautifulSoup, username: str) -> List[Trade]:
        """Parse the Activity section for recent trades"""
        trades = []
        
        # Find all activity items
        # The structure varies, so we look for patterns
        text = soup.get_text()
        
        # Pattern: "Buy/Sell [Market Name] Yes/No XX¢ XX.X shares $XX.XX X minutes/hours ago"
        # This is a simplified parser - in production you'd use more robust selectors
        
        lines = text.split('\n')
        current_trade = {}
        
        for i, line in enumerate(lines):
            line = line.strip()
            
            if line in ['Buy', 'Sell']:
                current_trade = {'type': line}
            elif current_trade.get('type') and not current_trade.get('market'):
                # This might be the market name
                if len(line) > 10 and '?' in line:
                    current_trade['market'] = line
            elif 'Yes' in line or 'No' in line:
                parts = line.split()
                for j, part in enumerate(parts):
                    if part in ['Yes', 'No']:
                        current_trade['outcome'] = part
                        # Look for price (XX¢)
                        if j + 1 < len(parts) and '¢' in parts[j + 1]:
                            current_trade['price'] = float(parts[j + 1].replace('¢', '')) / 100
                        # Look for shares
                        if j + 2 < len(parts) and 'shares' in line:
                            for k in range(j, len(parts)):
                                try:
                                    shares = float(parts[k].replace(',', ''))
                                    current_trade['shares'] = shares
                                    break
                                except:
                                    continue
            elif line.startswith('$') and current_trade.get('type'):
                try:
                    current_trade['amount'] = float(line.replace('$', '').replace(',', ''))
                except:
                    pass
            elif 'ago' in line.lower() and current_trade.get('type'):
                current_trade['time'] = line
                
                # Create trade object if we have enough info
                if all(k in current_trade for k in ['type', 'market', 'outcome']):
                    trade = Trade(
                        trader=username,
                        trade_type=current_trade.get('type', 'Unknown'),
                        market_question=current_trade.get('market', 'Unknown'),
                        market_url='',
                        outcome=current_trade.get('outcome', 'Unknown'),
                        price=current_trade.get('price', 0),
                        shares=current_trade.get('shares', 0),
                        amount=current_trade.get('amount', 0),
                        timestamp=current_trade.get('time', 'Unknown'),
                    )
                    trades.append(trade)
                
                current_trade = {}
        
        return trades
    
    def check_for_new_trades(self) -> List[Trade]:
        """Check all tracked traders for new trades"""
        self.new_trades = []
        
        for username in self.tracked_traders:
            trader = self.scrape_trader_profile(username)
            if not trader:
                continue
            
            for trade in trader.recent_trades:
                trade_id = trade.id
                if trade_id not in self.seen_trades:
                    self.seen_trades.add(trade_id)
                    self.new_trades.append(trade)
        
        return self.new_trades
    
    def display_trader_stats(self, username: str):
        """Display stats for a tracked trader"""
        trader = self.tracked_traders.get(username)
        if not trader:
            console.print(f"[red]Trader @{username} not found[/red]")
            return
        
        panel = Panel(
            f"[bold]P&L (Month):[/bold] ${trader.pnl_month:,.2f}\n"
            f"[bold]Positions:[/bold] ${trader.positions_value:,.2f}\n"
            f"[bold]Predictions:[/bold] {trader.predictions}\n"
            f"[bold]Last Checked:[/bold] {trader.last_checked or 'Never'}",
            title=f"📊 @{username}",
            border_style="cyan"
        )
        console.print(panel)
    
    def display_recent_activity(self, username: str, limit: int = 10):
        """Display recent trades for a trader"""
        trader = self.tracked_traders.get(username)
        if not trader:
            return
        
        table = Table(title=f"Recent Activity: @{username}")
        table.add_column("Action", style="cyan")
        table.add_column("Market", style="white", max_width=40)
        table.add_column("Position", style="yellow")
        table.add_column("Price", justify="right")
        table.add_column("Amount", justify="right", style="green")
        table.add_column("Time", style="dim")
        
        for trade in trader.recent_trades[:limit]:
            action_color = "green" if trade.trade_type == "Buy" else "red"
            table.add_row(
                f"[{action_color}]{trade.trade_type}[/{action_color}]",
                trade.market_question[:40] + "..." if len(trade.market_question) > 40 else trade.market_question,
                trade.outcome,
                f"{trade.price:.0%}" if trade.price else "?",
                f"${trade.amount:,.2f}" if trade.amount else "?",
                trade.timestamp
            )
        
        console.print(table)
    
    def display_new_trades_alert(self):
        """Display alert for new trades"""
        if not self.new_trades:
            console.print("[dim]No new trades detected[/dim]")
            return
        
        console.print(f"\n[bold yellow]🚨 {len(self.new_trades)} NEW TRADES DETECTED![/bold yellow]\n")
        
        for trade in self.new_trades:
            action_emoji = "🟢" if trade.trade_type == "Buy" else "🔴"
            console.print(
                f"{action_emoji} @{trade.trader} {trade.trade_type.upper()} "
                f"{trade.outcome} on [cyan]{trade.market_question[:50]}[/cyan]"
            )
            if trade.amount:
                console.print(f"   💰 ${trade.amount:,.2f} @ {trade.price:.0%}")
            console.print()
    
    def generate_copy_signals(self) -> List[Dict]:
        """Generate copy trading signals from new trades"""
        signals = []
        
        for trade in self.new_trades:
            signal = {
                "source_trader": trade.trader,
                "action": trade.trade_type,
                "market": trade.market_question,
                "outcome": trade.outcome,
                "price": trade.price,
                "suggested_amount": min(trade.amount * 0.5, 50),  # Copy at 50% size, max $50
                "timestamp": datetime.now().isoformat()
            }
            signals.append(signal)
        
        return signals
    
    def run_monitor(self, interval_minutes: int = 5):
        """Run continuous monitoring of tracked traders"""
        console.print(f"[bold]Starting copy trader monitor (checking every {interval_minutes} min)[/bold]")
        console.print(f"Tracking: {', '.join(self.tracked_traders.keys())}")
        
        try:
            while True:
                console.print(f"\n[dim]Checking traders at {datetime.now().strftime('%H:%M:%S')}...[/dim]")
                
                new_trades = self.check_for_new_trades()
                
                if new_trades:
                    self.display_new_trades_alert()
                    signals = self.generate_copy_signals()
                    
                    # Here you would execute the signals with the trading engine
                    for signal in signals:
                        console.print(f"[yellow]SIGNAL: {signal['action']} {signal['outcome']} "
                                     f"on {signal['market'][:40]}... "
                                     f"(${signal['suggested_amount']:.2f})[/yellow]")
                else:
                    console.print("[dim]No new activity[/dim]")
                
                time.sleep(interval_minutes * 60)
                
        except KeyboardInterrupt:
            console.print("\n[yellow]Monitor stopped[/yellow]")
        finally:
            self.close()
    
    def close(self):
        """Clean up resources"""
        if self.driver:
            self.driver.quit()
            self.driver = None


def main():
    import argparse
    
    parser = argparse.ArgumentParser(description="Polymarket Copy Trader")
    parser.add_argument("--trader", "-t", default="DREAMBIGx", help="Trader username to follow")
    parser.add_argument("--monitor", "-m", action="store_true", help="Run continuous monitoring")
    parser.add_argument("--interval", type=int, default=5, help="Check interval in minutes")
    parser.add_argument("--profile", default="Poly", help="Chrome profile to use")
    
    args = parser.parse_args()
    
    copier = CopyTrader(chrome_profile=args.profile)
    copier.add_trader(args.trader)
    
    try:
        # Initial fetch
        trader = copier.scrape_trader_profile(args.trader)
        
        if trader:
            copier.display_trader_stats(args.trader)
            copier.display_recent_activity(args.trader)
        
        if args.monitor:
            copier.run_monitor(interval_minutes=args.interval)
            
    finally:
        copier.close()


if __name__ == "__main__":
    main()
