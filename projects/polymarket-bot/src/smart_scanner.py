"""
Smart Scanner - Systematic market discovery with pre-trade checklist

Follows the trading policy:
1. Find short-term markets (<7 days)
2. Check liquidity (volume, spread)
3. Calculate edge vs external sources
4. Enforce risk limits
5. Execute only if all checks pass
"""

import os
import json
import requests
from datetime import datetime, timedelta
from dataclasses import dataclass
from typing import Optional, List, Tuple
from rich.console import Console
from rich.table import Table
from rich.panel import Panel
from dotenv import load_dotenv

load_dotenv()
console = Console()

# Load config from environment
MAX_TOTAL_USDC = float(os.getenv("MAX_TOTAL_USDC", 207))
MAX_EXPOSURE_USDC = float(os.getenv("MAX_EXPOSURE_USDC", 150))
MAX_PER_MARKET_USDC = float(os.getenv("MAX_PER_MARKET_USDC", 20))
MIN_ORDER_USDC = float(os.getenv("MIN_ORDER_USDC", 5))
MAX_ORDER_USDC = float(os.getenv("MAX_ORDER_USDC", 20))
MAX_OPEN_POSITIONS = int(os.getenv("MAX_OPEN_POSITIONS", 10))
MIN_EDGE = float(os.getenv("MIN_EDGE", 0.10))
MIN_VOLUME_24H = float(os.getenv("MIN_VOLUME_24H", 5000))
MAX_SPREAD = float(os.getenv("MAX_SPREAD", 0.05))
MAX_DAYS = int(os.getenv("MAX_DAYS_TO_RESOLUTION", 7))

GAMMA_API = "https://gamma-api.polymarket.com"
CLOB_HOST = "https://clob.polymarket.com"


@dataclass
class TradeOpportunity:
    """A validated trading opportunity"""
    market_id: str
    question: str
    slug: str
    token_id: str
    side: str  # "YES" or "NO"
    current_price: float
    our_estimate: float
    edge: float
    volume_24h: float
    spread: float
    days_to_resolution: int
    rationale: str
    
    @property
    def recommended_size(self) -> float:
        """Calculate position size based on edge and limits"""
        # Scale size with edge (higher edge = larger position)
        edge_multiplier = min(self.edge / 0.10, 2.0)  # Cap at 2x for 20%+ edge
        base_size = MIN_ORDER_USDC + (MAX_ORDER_USDC - MIN_ORDER_USDC) * (edge_multiplier - 1)
        return min(max(base_size, MIN_ORDER_USDC), MAX_ORDER_USDC)


@dataclass
class ChecklistResult:
    """Result of pre-trade checklist"""
    passed: bool
    checks: dict
    reason: str = ""


class SmartScanner:
    """
    Scans Polymarket for opportunities following strict trading policy.
    """
    
    def __init__(self, clob_client=None):
        self.client = clob_client
        self.current_positions = []
        self.current_exposure = 0.0
    
    def update_positions(self, positions: List[dict], exposure: float):
        """Update tracked positions and exposure"""
        self.current_positions = positions
        self.current_exposure = exposure
    
    def scan_markets(self) -> List[TradeOpportunity]:
        """
        Scan for opportunities meeting all criteria.
        """
        console.print("[cyan]📡 Scanning markets with policy filters...[/cyan]\n")
        
        opportunities = []
        
        # Fetch active markets
        resp = requests.get(f"{GAMMA_API}/markets?active=true&closed=false&limit=200")
        markets = resp.json()
        
        now = datetime.now()
        
        for m in markets:
            try:
                # Parse market data
                question = m.get('question', '')
                slug = m.get('slug', '')
                volume = float(m.get('volume', 0))
                end_date_str = m.get('endDate', '')
                
                if not end_date_str:
                    continue
                
                # Check time horizon
                end_date = datetime.fromisoformat(end_date_str.replace('Z', '+00:00')).replace(tzinfo=None)
                days_left = (end_date - now).days
                
                if days_left < 0 or days_left > MAX_DAYS:
                    continue
                
                # Check volume
                if volume < MIN_VOLUME_24H:
                    continue
                
                # Parse prices and tokens
                prices = m.get('outcomePrices', '[]')
                token_ids = m.get('clobTokenIds', '[]')
                
                if isinstance(prices, str):
                    prices = json.loads(prices)
                if isinstance(token_ids, str):
                    token_ids = json.loads(token_ids)
                
                if len(prices) < 2 or len(token_ids) < 2:
                    continue
                
                yes_price = float(prices[0])
                no_price = float(prices[1])
                
                # Skip resolved markets
                if yes_price > 0.95 or yes_price < 0.05:
                    continue
                
                # Calculate spread (simplified - would need orderbook for real spread)
                spread = abs(yes_price + no_price - 1.0)  # Approximate from prices
                
                if spread > MAX_SPREAD:
                    continue
                
                # This market passes basic filters
                # Now we need external data to calculate edge
                # (This would be enhanced with specific edge calculation)
                
                opportunities.append({
                    'market_id': m.get('id', ''),
                    'question': question,
                    'slug': slug,
                    'yes_price': yes_price,
                    'no_price': no_price,
                    'token_yes': token_ids[0],
                    'token_no': token_ids[1],
                    'volume': volume,
                    'spread': spread,
                    'days_left': days_left,
                    'end_date': end_date_str
                })
                
            except Exception as e:
                continue
        
        console.print(f"[green]Found {len(opportunities)} markets passing filters[/green]")
        return opportunities
    
    def run_checklist(self, opp: dict, our_estimate: float, rationale: str) -> ChecklistResult:
        """
        Run pre-trade checklist for an opportunity.
        
        Args:
            opp: Market opportunity dict
            our_estimate: Our probability estimate (0-1)
            rationale: Why we think this is positive EV
        """
        checks = {}
        
        # 1. Liquidity check
        checks['volume'] = opp['volume'] >= MIN_VOLUME_24H
        checks['spread'] = opp['spread'] <= MAX_SPREAD
        
        # 2. Time horizon
        checks['time_horizon'] = 0 <= opp['days_left'] <= MAX_DAYS
        
        # 3. Calculate edge
        yes_price = opp['yes_price']
        if our_estimate > yes_price:
            edge = our_estimate - yes_price
            side = "YES"
            entry_price = yes_price
        else:
            edge = yes_price - our_estimate
            side = "NO"
            entry_price = opp['no_price']
        
        checks['edge'] = edge >= MIN_EDGE
        
        # 4. Risk budget
        new_exposure = self.current_exposure + MAX_PER_MARKET_USDC
        checks['risk_budget'] = new_exposure <= MAX_EXPOSURE_USDC
        
        # 5. Position limit
        checks['position_limit'] = len(self.current_positions) < MAX_OPEN_POSITIONS
        
        # 6. Has rationale
        checks['has_rationale'] = len(rationale) > 10
        
        # Overall result
        all_passed = all(checks.values())
        
        if not all_passed:
            failed = [k for k, v in checks.items() if not v]
            reason = f"Failed checks: {', '.join(failed)}"
        else:
            reason = "All checks passed"
        
        return ChecklistResult(passed=all_passed, checks=checks, reason=reason)
    
    def display_checklist(self, result: ChecklistResult, opp: dict):
        """Display checklist results"""
        console.print(f"\n[bold]Pre-Trade Checklist: {opp['question'][:50]}...[/bold]")
        
        for check, passed in result.checks.items():
            status = "✅" if passed else "❌"
            console.print(f"  {status} {check}")
        
        if result.passed:
            console.print(f"\n[green]✅ {result.reason}[/green]")
        else:
            console.print(f"\n[red]❌ {result.reason}[/red]")


def scan_with_policy():
    """Run a full scan with policy enforcement"""
    scanner = SmartScanner()
    
    console.print(Panel(
        f"[bold cyan]Smart Scanner[/bold cyan]\n\n"
        f"Risk Limits:\n"
        f"  Max Exposure: ${MAX_EXPOSURE_USDC}\n"
        f"  Max Per Market: ${MAX_PER_MARKET_USDC}\n"
        f"  Min Edge: {MIN_EDGE:.0%}\n"
        f"  Max Days: {MAX_DAYS}\n"
        f"  Min Volume: ${MIN_VOLUME_24H:,}",
        title="📋 Trading Policy Active"
    ))
    
    opportunities = scanner.scan_markets()
    
    if opportunities:
        table = Table(title=f"Markets Passing Filters ({len(opportunities)})")
        table.add_column("Market", max_width=40)
        table.add_column("YES", justify="right")
        table.add_column("Volume", justify="right")
        table.add_column("Days", justify="right")
        
        for opp in opportunities[:15]:
            table.add_row(
                opp['question'][:40],
                f"{opp['yes_price']:.0%}",
                f"${opp['volume']:,.0f}",
                str(opp['days_left'])
            )
        
        console.print(table)
    
    return opportunities


if __name__ == "__main__":
    scan_with_policy()
