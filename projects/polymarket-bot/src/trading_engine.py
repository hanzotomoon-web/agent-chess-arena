"""
Trading Engine - Execute trades on Polymarket

Uses the official py-clob-client to place bets.
Includes risk management and position tracking.
"""

import os
import json
from typing import Optional, Dict, List
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from decimal import Decimal
from rich.console import Console
from dotenv import load_dotenv

from py_clob_client.client import ClobClient
from py_clob_client.clob_types import (
    ApiCreds,
    OrderArgs, 
    MarketOrderArgs, 
    OrderType,
    OpenOrderParams,
    BookParams
)
from py_clob_client.order_builder.constants import BUY, SELL

load_dotenv()
console = Console()

# Configuration
CLOB_HOST = os.getenv("CLOB_HOST", "https://clob.polymarket.com")
CHAIN_ID = 137  # Polygon
PRIVATE_KEY = os.getenv("PRIVATE_KEY")
FUNDER_ADDRESS = os.getenv("FUNDER_ADDRESS")
POLY_API_KEY = os.getenv("POLY_API_KEY")
POLY_SECRET = os.getenv("POLY_SECRET")
POLY_PASSPHRASE = os.getenv("POLY_PASSPHRASE")

# Risk Management
MAX_BET_PERCENT = float(os.getenv("MAX_BET_PERCENT", 0.10))  # 10% of balance
MAX_BET_SIZE = float(os.getenv("MAX_BET_SIZE", 20))  # Hard cap
DAILY_LOSS_LIMIT = float(os.getenv("DAILY_LOSS_LIMIT", 50))
MIN_EDGE = float(os.getenv("MIN_EDGE", 0.15))

# USDCe contract on Polygon
USDC_ADDRESS = "0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174"


@dataclass
class Position:
    """A position in a market"""
    token_id: str
    market_question: str
    side: str  # BUY or SELL
    shares: float
    entry_price: float
    timestamp: str
    
    @property
    def value(self) -> float:
        return self.shares * self.entry_price


@dataclass
class TradingState:
    """Track trading state and P&L"""
    positions: List[Position] = field(default_factory=list)
    daily_pnl: float = 0
    total_pnl: float = 0
    trades_today: int = 0
    last_reset: str = ""
    
    def reset_daily(self):
        """Reset daily counters"""
        self.daily_pnl = 0
        self.trades_today = 0
        self.last_reset = datetime.now().isoformat()


class TradingEngine:
    """Execute trades on Polymarket with risk management"""
    
    def __init__(self, dry_run: bool = True):
        """
        Initialize trading engine.
        
        Args:
            dry_run: If True, simulate trades without executing
        """
        self.dry_run = dry_run
        self.state = TradingState()
        self.client = None
        self._cached_balance = None
        self._balance_fetch_time = None
        
        if not dry_run:
            self._init_client()
    
    def get_wallet_balance(self, force_refresh: bool = False) -> float:
        """
        Get wallet USDC balance on Polygon.
        Caches for 60 seconds to avoid excessive RPC calls.
        """
        import requests
        from datetime import datetime, timedelta
        
        # Return cached if fresh
        if not force_refresh and self._cached_balance is not None:
            if self._balance_fetch_time and datetime.now() - self._balance_fetch_time < timedelta(seconds=60):
                return self._cached_balance
        
        # ERC20 balanceOf call
        data = f"0x70a08231000000000000000000000000{FUNDER_ADDRESS[2:].lower()}"
        payload = {
            "jsonrpc": "2.0",
            "method": "eth_call",
            "params": [{"to": USDC_ADDRESS, "data": data}, "latest"],
            "id": 1
        }
        
        try:
            resp = requests.post("https://polygon-rpc.com", json=payload, timeout=10)
            result = resp.json().get("result", "0x0")
            balance_wei = int(result, 16)
            balance_usdc = balance_wei / 1e6  # USDC has 6 decimals
            
            self._cached_balance = balance_usdc
            self._balance_fetch_time = datetime.now()
            return balance_usdc
        except Exception as e:
            console.print(f"[red]Error fetching balance: {e}[/red]")
            return self._cached_balance or 0.0
    
    def calculate_bet_size(self, confidence: float = 1.0) -> float:
        """
        Calculate bet size based on 10% of balance rule.
        
        Args:
            confidence: Scale factor (0.0 to 1.0)
        
        Returns:
            Bet size in USDC
        """
        balance = self.get_wallet_balance()
        percent_bet = balance * MAX_BET_PERCENT * confidence
        
        # Apply hard cap
        bet_size = min(percent_bet, MAX_BET_SIZE)
        
        console.print(f"[dim]Balance: ${balance:.2f} → {MAX_BET_PERCENT:.0%} = ${percent_bet:.2f} (capped: ${bet_size:.2f})[/dim]")
        return bet_size
    
    def _init_client(self):
        """Initialize the CLOB client with auth"""
        if not PRIVATE_KEY or not FUNDER_ADDRESS:
            raise ValueError(
                "PRIVATE_KEY and FUNDER_ADDRESS required for live trading. "
                "Set them in .env file."
            )
        
        # Use pre-configured API credentials from .env
        creds = ApiCreds(
            api_key=POLY_API_KEY,
            api_secret=POLY_SECRET,
            api_passphrase=POLY_PASSPHRASE
        )
        
        self.client = ClobClient(
            host=CLOB_HOST,
            key=PRIVATE_KEY,
            chain_id=CHAIN_ID,
            creds=creds,
            signature_type=1,  # Email/Magic wallet (POLY_PROXY)
            funder=FUNDER_ADDRESS
        )
        
        console.print("[green]✓ Trading client initialized[/green]")
    
    def get_market_price(self, token_id: str) -> Optional[float]:
        """Get current market price for a token"""
        try:
            if self.dry_run:
                # In dry run, use read-only client
                client = ClobClient(CLOB_HOST)
            else:
                client = self.client
                
            midpoint = client.get_midpoint(token_id)
            return float(midpoint) if midpoint else None
        except Exception as e:
            console.print(f"[red]Error getting price: {e}[/red]")
            return None
    
    def get_order_book(self, token_id: str) -> Optional[Dict]:
        """Get order book for a token"""
        try:
            client = ClobClient(CLOB_HOST) if self.dry_run else self.client
            book = client.get_order_book(token_id)
            return {
                "bids": book.bids if hasattr(book, 'bids') else [],
                "asks": book.asks if hasattr(book, 'asks') else [],
                "market": book.market if hasattr(book, 'market') else None
            }
        except Exception as e:
            console.print(f"[red]Error getting order book: {e}[/red]")
            return None
    
    def calculate_edge(
        self, 
        market_price: float, 
        our_probability: float
    ) -> float:
        """
        Calculate our edge vs the market.
        
        Positive edge = we think YES is underpriced
        Negative edge = we think NO is underpriced
        """
        return our_probability - market_price
    
    def should_trade(
        self, 
        edge: float,
        bet_size: float
    ) -> tuple[bool, str]:
        """
        Check if we should take this trade based on risk rules.
        
        Returns: (should_trade, reason)
        """
        # Check minimum edge
        if abs(edge) < MIN_EDGE:
            return False, f"Edge {edge:.1%} below minimum {MIN_EDGE:.1%}"
        
        # Check bet size
        if bet_size > MAX_BET_SIZE:
            return False, f"Bet size ${bet_size} exceeds max ${MAX_BET_SIZE}"
        
        # Check daily loss limit
        if self.state.daily_pnl < -DAILY_LOSS_LIMIT:
            return False, f"Daily loss limit ${DAILY_LOSS_LIMIT} reached"
        
        return True, "OK"
    
    def place_market_order(
        self,
        token_id: str,
        side: str,  # "BUY" or "SELL"
        amount: float,  # USDC amount
        market_question: str = ""
    ) -> Optional[Dict]:
        """
        Place a market order (fill immediately at best price).
        
        Args:
            token_id: The outcome token to trade
            side: BUY or SELL
            amount: Amount in USDC
            market_question: Description for logging
        """
        side_const = BUY if side.upper() == "BUY" else SELL
        
        console.print(f"\n[yellow]{'🔵' if self.dry_run else '🔴'} "
                     f"{'[DRY RUN] ' if self.dry_run else ''}"
                     f"Market Order: {side} ${amount:.2f}[/yellow]")
        console.print(f"[dim]Token: {token_id[:20]}...[/dim]")
        console.print(f"[dim]Market: {market_question[:50]}...[/dim]")
        
        if self.dry_run:
            # Simulate the trade
            current_price = self.get_market_price(token_id) or 0.5
            shares = amount / current_price
            
            result = {
                "status": "simulated",
                "side": side,
                "amount": amount,
                "price": current_price,
                "shares": shares,
                "token_id": token_id
            }
            
            # Track position
            self.state.positions.append(Position(
                token_id=token_id,
                market_question=market_question,
                side=side,
                shares=shares,
                entry_price=current_price,
                timestamp=datetime.now().isoformat()
            ))
            
            console.print(f"[green]✓ Simulated: {shares:.2f} shares @ ${current_price:.3f}[/green]")
            return result
        
        # Live trading
        try:
            order = MarketOrderArgs(
                token_id=token_id,
                amount=amount,
                side=side_const,
                order_type=OrderType.FOK  # Fill or Kill
            )
            
            signed_order = self.client.create_market_order(order)
            response = self.client.post_order(signed_order, OrderType.FOK)
            
            console.print(f"[green]✓ Order executed: {response}[/green]")
            
            self.state.trades_today += 1
            return response
            
        except Exception as e:
            console.print(f"[red]✗ Order failed: {e}[/red]")
            return None
    
    def place_limit_order(
        self,
        token_id: str,
        side: str,
        price: float,  # Price per share (0.00 to 1.00)
        size: float,   # Number of shares
        market_question: str = ""
    ) -> Optional[Dict]:
        """
        Place a limit order (wait for price).
        
        Args:
            token_id: The outcome token to trade
            side: BUY or SELL
            price: Limit price (0.00 to 1.00)
            size: Number of shares
            market_question: Description for logging
        """
        side_const = BUY if side.upper() == "BUY" else SELL
        
        console.print(f"\n[yellow]{'🔵' if self.dry_run else '🔴'} "
                     f"{'[DRY RUN] ' if self.dry_run else ''}"
                     f"Limit Order: {side} {size} shares @ ${price:.3f}[/yellow]")
        
        if self.dry_run:
            result = {
                "status": "simulated",
                "order_type": "limit",
                "side": side,
                "price": price,
                "size": size,
                "token_id": token_id
            }
            console.print(f"[green]✓ Limit order simulated[/green]")
            return result
        
        try:
            order = OrderArgs(
                token_id=token_id,
                price=price,
                size=size,
                side=side_const
            )
            
            signed_order = self.client.create_order(order)
            response = self.client.post_order(signed_order, OrderType.GTC)
            
            console.print(f"[green]✓ Limit order placed: {response}[/green]")
            return response
            
        except Exception as e:
            console.print(f"[red]✗ Limit order failed: {e}[/red]")
            return None
    
    def get_open_orders(self) -> List[Dict]:
        """Get all open orders"""
        if self.dry_run:
            return []
            
        try:
            orders = self.client.get_orders(OpenOrderParams())
            return orders
        except Exception as e:
            console.print(f"[red]Error getting orders: {e}[/red]")
            return []
    
    def cancel_all_orders(self) -> bool:
        """Cancel all open orders"""
        if self.dry_run:
            console.print("[yellow]DRY RUN: Would cancel all orders[/yellow]")
            return True
            
        try:
            self.client.cancel_all()
            console.print("[green]✓ All orders cancelled[/green]")
            return True
        except Exception as e:
            console.print(f"[red]Error cancelling orders: {e}[/red]")
            return False
    
    def display_state(self):
        """Display current trading state"""
        console.print("\n[bold cyan]═══ Trading State ═══[/bold cyan]")
        console.print(f"Mode: {'🔵 DRY RUN' if self.dry_run else '🔴 LIVE'}")
        console.print(f"Daily P&L: ${self.state.daily_pnl:,.2f}")
        console.print(f"Total P&L: ${self.state.total_pnl:,.2f}")
        console.print(f"Trades Today: {self.state.trades_today}")
        console.print(f"Open Positions: {len(self.state.positions)}")
        
        if self.state.positions:
            console.print("\n[yellow]Positions:[/yellow]")
            for pos in self.state.positions:
                console.print(f"  • {pos.side} {pos.shares:.2f} @ ${pos.entry_price:.3f} "
                            f"[{pos.market_question[:30]}...]")


def main():
    """Demo the trading engine in dry run mode"""
    console.print("[bold]🚀 Polymarket Trading Engine Demo[/bold]\n")
    
    # Always start in dry run mode for safety
    engine = TradingEngine(dry_run=True)
    
    # Example: Get a market price
    # You'd get this token_id from the market scanner
    example_token = "53135072462907880191400140706440867753044989936304433583131786753949599718775"
    
    price = engine.get_market_price(example_token)
    if price:
        console.print(f"Market price: ${price:.3f}")
        
        # Simulate edge calculation
        our_estimate = 0.65  # We think YES has 65% chance
        edge = engine.calculate_edge(price, our_estimate)
        
        should, reason = engine.should_trade(edge, 50.0)
        console.print(f"Edge: {edge:.1%}")
        console.print(f"Should trade: {should} ({reason})")
        
        if should:
            engine.place_market_order(
                token_id=example_token,
                side="BUY",
                amount=50.0,
                market_question="Example market"
            )
    
    engine.display_state()


if __name__ == "__main__":
    main()
