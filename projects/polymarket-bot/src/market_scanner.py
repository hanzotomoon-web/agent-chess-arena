"""
Market Scanner - Find mention/word prediction markets on Polymarket

Strategy: Scan for markets about politicians saying specific words.
These "mention markets" have shown 80%+ win rates for savvy traders.

Updated: Now properly scans EVENTS API for multi-market mention events
"""

import os
import re
import json
import requests
from typing import List, Dict, Optional, Tuple
from dataclasses import dataclass, field
from datetime import datetime
from rich.console import Console
from rich.table import Table

console = Console()

GAMMA_API = os.getenv("GAMMA_API", "https://gamma-api.polymarket.com")

# Known mention event patterns (slugs)
MENTION_EVENT_PATTERNS = [
    "what-will-trump-say",
    "what-will-biden-say", 
    "what-nicknames-will-trump",
    "will-trump-mention",
    "will-trump-say",
    "what-places-will-trump-mention",
    "state-of-the-union",
]

# Politicians and public figures to track
TRACKED_FIGURES = [
    "trump", "biden", "vance", "harris", "pelosi", "mcconnell",
    "desantis", "newsom", "aoc", "musk", "zuckerberg"
]


@dataclass
class MentionMarket:
    """A single market betting on whether someone will say something"""
    id: str
    question: str
    slug: str
    word: str  # The word being bet on
    end_date: str
    volume: float
    liquidity: float
    yes_price: float
    no_price: float
    token_id_yes: str
    token_id_no: str
    event_title: str
    event_slug: str
    
    @property
    def is_active(self) -> bool:
        try:
            end = datetime.fromisoformat(self.end_date.replace('Z', '+00:00'))
            return end > datetime.now().astimezone()
        except:
            return True
    
    @property
    def implied_probability(self) -> float:
        """Current market-implied probability of YES"""
        return self.yes_price


@dataclass
class MentionEvent:
    """An event containing multiple mention markets"""
    id: str
    title: str
    slug: str
    description: str
    end_date: str
    total_volume: float
    total_liquidity: float
    markets: List[MentionMarket] = field(default_factory=list)
    
    @property
    def market_count(self) -> int:
        return len(self.markets)


class MarketScanner:
    """Scans Polymarket for mention/word-prediction markets"""
    
    def __init__(self):
        self.session = requests.Session()
        self.session.headers.update({
            "User-Agent": "PolymarketBot/1.0"
        })
    
    def fetch_event_by_id(self, event_id: str) -> Optional[Dict]:
        """Fetch a specific event by ID"""
        try:
            resp = self.session.get(f"{GAMMA_API}/events/{event_id}")
            resp.raise_for_status()
            return resp.json()
        except Exception as e:
            console.print(f"[red]Error fetching event {event_id}: {e}[/red]")
            return None
    
    def fetch_event_by_slug(self, slug: str) -> Optional[Dict]:
        """Fetch a specific event by slug"""
        try:
            resp = self.session.get(f"{GAMMA_API}/events", params={"slug": slug})
            resp.raise_for_status()
            data = resp.json()
            return data[0] if data else None
        except Exception as e:
            console.print(f"[red]Error fetching event {slug}: {e}[/red]")
            return None
    
    def fetch_all_events(self, active_only: bool = True, limit: int = 500) -> List[Dict]:
        """Fetch all events from Gamma API"""
        params = {
            "limit": limit,
            "active": str(active_only).lower(),
        }
        
        try:
            resp = self.session.get(f"{GAMMA_API}/events", params=params)
            resp.raise_for_status()
            return resp.json()
        except Exception as e:
            console.print(f"[red]Error fetching events: {e}[/red]")
            return []
    
    def is_mention_event(self, event: Dict) -> bool:
        """Check if an event is a mention/word-prediction event"""
        title = event.get("title", "").lower()
        slug = event.get("slug", "").lower()
        description = event.get("description", "").lower()
        
        # Check for known patterns
        for pattern in MENTION_EVENT_PATTERNS:
            if pattern in slug:
                return True
        
        # Check title patterns
        mention_patterns = [
            r'will .+ say',
            r'what will .+ say',
            r'will .+ mention',
            r'what .+ will .+ say',
            r'nicknames',
        ]
        
        for pattern in mention_patterns:
            if re.search(pattern, title):
                return True
        
        # Check description for mention market rules
        if "verbal mention" in description or "mention" in title and any(f in title for f in TRACKED_FIGURES):
            return True
        
        return False
    
    def extract_word_from_question(self, question: str) -> str:
        """Extract the word being bet on from a market question"""
        # Pattern: Will Trump say "word"...
        match = re.search(r'say ["\']([^"\']+)["\']', question, re.IGNORECASE)
        if match:
            return match.group(1)
        
        # Pattern: Will Trump say word this week
        match = re.search(r'say (\w+)', question, re.IGNORECASE)
        if match:
            return match.group(1)
        
        # Try to extract from the question structure
        parts = question.split("?")[0].split()
        if len(parts) > 3:
            return parts[-1]
        
        return question[:30]
    
    def parse_market(self, market: Dict, event: Dict) -> Optional[MentionMarket]:
        """Parse a market dict into a MentionMarket object"""
        try:
            question = market.get("question", "")
            word = self.extract_word_from_question(question)
            
            # Parse prices
            prices = market.get("outcomePrices", "[0.5, 0.5]")
            if isinstance(prices, str):
                prices = json.loads(prices)
            yes_price = float(prices[0]) if prices else 0.5
            no_price = float(prices[1]) if len(prices) > 1 else 1 - yes_price
            
            # Parse token IDs
            token_ids = market.get("clobTokenIds", "[]")
            if isinstance(token_ids, str):
                token_ids = json.loads(token_ids)
            token_yes = token_ids[0] if token_ids else ""
            token_no = token_ids[1] if len(token_ids) > 1 else ""
            
            return MentionMarket(
                id=market.get("id", ""),
                question=question,
                slug=market.get("slug", ""),
                word=word,
                end_date=market.get("endDate", event.get("endDate", "")),
                volume=float(market.get("volume", 0) or 0),
                liquidity=float(market.get("liquidity", 0) or 0),
                yes_price=yes_price,
                no_price=no_price,
                token_id_yes=token_yes,
                token_id_no=token_no,
                event_title=event.get("title", ""),
                event_slug=event.get("slug", "")
            )
        except Exception as e:
            console.print(f"[red]Error parsing market: {e}[/red]")
            return None
    
    def parse_event(self, event_data: Dict) -> Optional[MentionEvent]:
        """Parse an event dict into a MentionEvent object"""
        try:
            event = MentionEvent(
                id=event_data.get("id", ""),
                title=event_data.get("title", ""),
                slug=event_data.get("slug", ""),
                description=event_data.get("description", ""),
                end_date=event_data.get("endDate", ""),
                total_volume=float(event_data.get("volume", 0) or 0),
                total_liquidity=float(event_data.get("liquidity", 0) or 0),
            )
            
            # Parse individual markets
            for m in event_data.get("markets", []):
                market = self.parse_market(m, event_data)
                if market:
                    event.markets.append(market)
            
            return event
        except Exception as e:
            console.print(f"[red]Error parsing event: {e}[/red]")
            return None
    
    def scan_for_mention_events(self) -> List[MentionEvent]:
        """Scan for active mention events"""
        console.print("[cyan]📡 Scanning for mention markets...[/cyan]")
        
        mention_events = []
        
        # Method 1: Scan all events
        all_events = self.fetch_all_events(active_only=True, limit=500)
        
        for e in all_events:
            if self.is_mention_event(e):
                # Fetch full event details
                full_event = self.fetch_event_by_id(e.get("id"))
                if full_event:
                    parsed = self.parse_event(full_event)
                    if parsed and parsed.markets:
                        mention_events.append(parsed)
        
        # Method 2: Check known event patterns directly
        # This catches events that might not be in the main listing
        known_slugs = [
            "what-will-trump-say-this-week-february-8",
            "what-will-trump-say-in-february",
            "what-nicknames-will-trump-say-by-february-28",
            "what-places-will-trump-mention-during-the-state-of-the-union-address",
        ]
        
        existing_slugs = {e.slug for e in mention_events}
        
        for slug in known_slugs:
            if slug not in existing_slugs:
                event_data = self.fetch_event_by_slug(slug)
                if event_data:
                    parsed = self.parse_event(event_data)
                    if parsed and parsed.markets:
                        mention_events.append(parsed)
        
        # Sort by volume
        mention_events.sort(key=lambda x: x.total_volume, reverse=True)
        
        total_markets = sum(e.market_count for e in mention_events)
        console.print(f"[green]Found {len(mention_events)} mention events with {total_markets} markets[/green]")
        
        return mention_events
    
    def get_all_markets(self, events: List[MentionEvent]) -> List[MentionMarket]:
        """Flatten all markets from events into a single list"""
        markets = []
        for event in events:
            markets.extend(event.markets)
        return sorted(markets, key=lambda x: x.volume, reverse=True)
    
    def display_events(self, events: List[MentionEvent]):
        """Display events in a nice format"""
        for event in events:
            console.print(f"\n[bold cyan]📊 {event.title}[/bold cyan]")
            console.print(f"[dim]Volume: ${event.total_volume:,.0f} | Markets: {event.market_count} | Ends: {event.end_date}[/dim]")
            
            table = Table(show_header=True, header_style="bold")
            table.add_column("Word", style="yellow", max_width=25)
            table.add_column("YES Price", style="green", justify="right")
            table.add_column("NO Price", style="red", justify="right")
            table.add_column("Volume", style="blue", justify="right")
            
            for m in sorted(event.markets, key=lambda x: x.volume, reverse=True)[:15]:
                table.add_row(
                    m.word[:25],
                    f"${m.yes_price:.2f}",
                    f"${m.no_price:.2f}",
                    f"${m.volume:,.0f}"
                )
            
            console.print(table)
    
    def display_top_markets(self, markets: List[MentionMarket], limit: int = 20):
        """Display top markets by volume"""
        console.print(f"\n[bold cyan]🔥 Top {limit} Mention Markets by Volume[/bold cyan]")
        
        table = Table(show_header=True, header_style="bold")
        table.add_column("Word", style="yellow", max_width=20)
        table.add_column("Event", style="dim", max_width=30)
        table.add_column("YES", style="green", justify="right")
        table.add_column("Volume", style="blue", justify="right")
        
        for m in markets[:limit]:
            event_short = m.event_title[:30] + "..." if len(m.event_title) > 30 else m.event_title
            table.add_row(
                m.word[:20],
                event_short,
                f"{m.yes_price:.0%}",
                f"${m.volume:,.0f}"
            )
        
        console.print(table)


def main():
    scanner = MarketScanner()
    events = scanner.scan_for_mention_events()
    
    if events:
        scanner.display_events(events)
        
        all_markets = scanner.get_all_markets(events)
        scanner.display_top_markets(all_markets)
    else:
        console.print("[yellow]No mention events found.[/yellow]")


if __name__ == "__main__":
    main()
