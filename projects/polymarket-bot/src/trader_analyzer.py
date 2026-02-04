"""
Trader Analyzer - Study winning traders on Polymarket

Goal: Find traders with high win rates, analyze their strategies,
and identify patterns we can replicate.
"""

import os
import re
import json
import time
import requests
from typing import List, Dict, Optional
from dataclasses import dataclass, field
from datetime import datetime
from rich.console import Console
from rich.table import Table
from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
from webdriver_manager.chrome import ChromeDriverManager
from bs4 import BeautifulSoup

console = Console()

# Known successful mention market traders to analyze
KNOWN_WINNERS = [
    "DREAMBIGx",  # The trader from the tweet - $23k/month, 80% win rate
    # Add more as we discover them
]


@dataclass
class Trade:
    """A single trade made by a trader"""
    market_question: str
    outcome: str  # YES or NO
    amount: float
    price: float
    timestamp: str
    resolved: bool = False
    won: Optional[bool] = None


@dataclass 
class TraderProfile:
    """Profile of a Polymarket trader"""
    username: str
    address: Optional[str] = None
    total_volume: float = 0
    win_rate: float = 0
    profit_loss: float = 0
    trades: List[Trade] = field(default_factory=list)
    specialization: List[str] = field(default_factory=list)  # Types of markets they focus on
    
    @property
    def total_trades(self) -> int:
        return len(self.trades)
    
    @property
    def wins(self) -> int:
        return sum(1 for t in self.trades if t.won is True)
    
    def calculate_win_rate(self) -> float:
        resolved = [t for t in self.trades if t.resolved]
        if not resolved:
            return 0
        return self.wins / len(resolved)


class TraderAnalyzer:
    """Analyzes successful Polymarket traders"""
    
    def __init__(self, chrome_profile: str = "Poly"):
        self.chrome_profile = chrome_profile
        self.session = requests.Session()
        self.driver = None
        
    def _get_chrome_driver(self) -> webdriver.Chrome:
        """Get Chrome driver with VPN profile"""
        if self.driver:
            return self.driver
            
        options = Options()
        
        # Use the Poly profile with VPN
        # Profile path varies by OS
        home = os.path.expanduser("~")
        profile_path = f"{home}/Library/Application Support/Google/Chrome"
        
        options.add_argument(f"--user-data-dir={profile_path}")
        options.add_argument(f"--profile-directory={self.chrome_profile}")
        options.add_argument("--no-sandbox")
        options.add_argument("--disable-dev-shm-usage")
        
        # Don't run headless - need VPN extension to work
        # options.add_argument("--headless")
        
        service = Service(ChromeDriverManager().install())
        self.driver = webdriver.Chrome(service=service, options=options)
        return self.driver
    
    def scrape_trader_profile(self, username: str) -> Optional[TraderProfile]:
        """Scrape a trader's profile from Polymarket"""
        console.print(f"[cyan]Analyzing trader: @{username}[/cyan]")
        
        try:
            driver = self._get_chrome_driver()
            url = f"https://polymarket.com/@{username}"
            driver.get(url)
            
            # Wait for page to load
            time.sleep(3)
            WebDriverWait(driver, 10).until(
                EC.presence_of_element_located((By.TAG_NAME, "body"))
            )
            
            # Get page source and parse
            soup = BeautifulSoup(driver.page_source, 'html.parser')
            
            profile = TraderProfile(username=username)
            
            # Extract stats (selectors may need adjustment based on actual page structure)
            # This is a template - actual selectors depend on Polymarket's HTML
            stats_elements = soup.find_all(attrs={"data-testid": re.compile("stat")})
            
            for elem in stats_elements:
                text = elem.get_text().lower()
                if "volume" in text:
                    try:
                        profile.total_volume = self._parse_money(text)
                    except:
                        pass
                elif "profit" in text or "p&l" in text:
                    try:
                        profile.profit_loss = self._parse_money(text)
                    except:
                        pass
            
            # Try to find trade history
            # Note: This may require scrolling/pagination
            trades_section = soup.find(attrs={"data-testid": "trades"}) or soup.find(class_=re.compile("trade"))
            
            if trades_section:
                trade_items = trades_section.find_all(attrs={"data-testid": re.compile("trade-item")})
                for item in trade_items[:50]:  # Limit to recent trades
                    trade = self._parse_trade_item(item)
                    if trade:
                        profile.trades.append(trade)
            
            # Calculate win rate
            profile.win_rate = profile.calculate_win_rate()
            
            console.print(f"[green]Found {profile.total_trades} trades for @{username}[/green]")
            return profile
            
        except Exception as e:
            console.print(f"[red]Error scraping @{username}: {e}[/red]")
            return None
    
    def _parse_money(self, text: str) -> float:
        """Parse money strings like '$1,234' or '1.2k'"""
        text = text.replace("$", "").replace(",", "").strip()
        multipliers = {"k": 1000, "m": 1000000, "b": 1000000000}
        
        for suffix, mult in multipliers.items():
            if text.endswith(suffix):
                return float(text[:-1]) * mult
        
        return float(text)
    
    def _parse_trade_item(self, item) -> Optional[Trade]:
        """Parse a trade item from HTML"""
        try:
            # This is a template - actual parsing depends on HTML structure
            question = item.find(class_=re.compile("question"))
            outcome = item.find(class_=re.compile("outcome"))
            amount = item.find(class_=re.compile("amount"))
            
            return Trade(
                market_question=question.get_text() if question else "Unknown",
                outcome=outcome.get_text() if outcome else "Unknown",
                amount=self._parse_money(amount.get_text()) if amount else 0,
                price=0.5,  # Default
                timestamp=datetime.now().isoformat()
            )
        except:
            return None
    
    def analyze_trading_patterns(self, profile: TraderProfile) -> Dict:
        """Analyze a trader's patterns"""
        patterns = {
            "total_trades": profile.total_trades,
            "win_rate": profile.win_rate,
            "avg_trade_size": 0,
            "preferred_markets": [],
            "timing_patterns": {},
            "risk_profile": "unknown"
        }
        
        if profile.trades:
            patterns["avg_trade_size"] = sum(t.amount for t in profile.trades) / len(profile.trades)
            
            # Categorize markets
            market_types = {}
            for trade in profile.trades:
                q = trade.market_question.lower()
                if any(kw in q for kw in ["say", "mention", "word", "speech"]):
                    market_types["mention"] = market_types.get("mention", 0) + 1
                elif any(kw in q for kw in ["election", "vote", "win"]):
                    market_types["political"] = market_types.get("political", 0) + 1
                elif any(kw in q for kw in ["price", "crypto", "bitcoin"]):
                    market_types["crypto"] = market_types.get("crypto", 0) + 1
                else:
                    market_types["other"] = market_types.get("other", 0) + 1
            
            patterns["preferred_markets"] = sorted(
                market_types.items(), 
                key=lambda x: x[1], 
                reverse=True
            )
        
        return patterns
    
    def display_profile(self, profile: TraderProfile):
        """Display trader profile in a nice format"""
        console.print(f"\n[bold cyan]═══ Trader: @{profile.username} ═══[/bold cyan]")
        
        table = Table(show_header=False)
        table.add_column("Metric", style="yellow")
        table.add_column("Value", style="green")
        
        table.add_row("Total Volume", f"${profile.total_volume:,.2f}")
        table.add_row("Profit/Loss", f"${profile.profit_loss:,.2f}")
        table.add_row("Total Trades", str(profile.total_trades))
        table.add_row("Win Rate", f"{profile.win_rate:.1%}")
        
        console.print(table)
        
        patterns = self.analyze_trading_patterns(profile)
        if patterns["preferred_markets"]:
            console.print("\n[yellow]Market Preferences:[/yellow]")
            for market_type, count in patterns["preferred_markets"]:
                console.print(f"  • {market_type}: {count} trades")
    
    def find_winning_traders(self, min_win_rate: float = 0.7) -> List[TraderProfile]:
        """
        Find traders with high win rates.
        
        Note: Polymarket doesn't have a public leaderboard API,
        so we need to discover traders through:
        1. Known successful traders
        2. Analyzing trade history on markets
        3. Social media mentions
        """
        winners = []
        
        for username in KNOWN_WINNERS:
            profile = self.scrape_trader_profile(username)
            if profile and profile.win_rate >= min_win_rate:
                winners.append(profile)
                self.display_profile(profile)
        
        return winners
    
    def close(self):
        """Clean up resources"""
        if self.driver:
            self.driver.quit()


def main():
    analyzer = TraderAnalyzer(chrome_profile="Poly")
    
    try:
        console.print("[bold]🔍 Analyzing successful Polymarket traders...[/bold]\n")
        winners = analyzer.find_winning_traders(min_win_rate=0.7)
        
        if winners:
            console.print(f"\n[green]Found {len(winners)} winning traders to study![/green]")
        else:
            console.print("[yellow]No winning traders found with >70% win rate[/yellow]")
            
    finally:
        analyzer.close()


if __name__ == "__main__":
    main()
