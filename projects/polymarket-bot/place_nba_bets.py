#!/usr/bin/env python3
"""Place NBA bets based on ESPN vs Polymarket edge analysis"""

import os
import json
import requests
from dotenv import load_dotenv
from py_clob_client.client import ClobClient
from py_clob_client.clob_types import OrderArgs, ApiCreds
from py_clob_client.order_builder.constants import BUY

load_dotenv()

# Initialize client
client = ClobClient(
    host='https://clob.polymarket.com',
    key=os.getenv('PRIVATE_KEY'),
    chain_id=137,
    signature_type=1,
    funder=os.getenv('FUNDER_ADDRESS')
)

# Set API credentials
api_creds = ApiCreds(
    api_key=os.getenv('POLY_API_KEY'),
    api_secret=os.getenv('POLY_SECRET'),
    api_passphrase=os.getenv('POLY_PASSPHRASE')
)
client.set_api_creds(api_creds)

print("=== PLACING NBA BETS ===\n")

# First, get current orderbook prices to ensure best execution
def get_best_ask(token_id):
    """Get best ask price from orderbook"""
    try:
        book = client.get_order_book(token_id)
        asks = book.get('asks', [])
        if asks:
            return float(asks[0].get('price', 0))
    except:
        pass
    return None

# NBA games with edges (from ESPN vs Polymarket analysis)
trades = [
    {
        "name": "Kings vs Grizzlies - Kings Win",
        "token_id": "34670830575379670604713041905578652642551198448005374366121062795467148458870",
        "target_price": 0.51,  # Willing to pay up to 51%
        "edge": 3.5,
        "amount_usd": 15
    },
    {
        "name": "Knicks vs Nuggets - Knicks Win", 
        "token_id": "54694537859508959620425573839194480545719666379716079641952603519319948609002",
        "target_price": 0.65,  # Willing to pay up to 65%
        "edge": 3.5,
        "amount_usd": 12
    },
    {
        "name": "Timberwolves vs Raptors - Wolves Win",
        "token_id": "85970303123749888147773900206745877960943749598565334089487300520517508353158",
        "target_price": 0.54,  # Willing to pay up to 54%
        "edge": 1.5,
        "amount_usd": 10
    }
]

total_invested = 0

for trade in trades:
    print(f"🏀 {trade['name']}")
    
    # Get current best ask
    best_ask = get_best_ask(trade['token_id'])
    if best_ask:
        print(f"   Best Ask: ${best_ask:.3f}")
    
    # Use best ask or target price
    price = min(best_ask or trade['target_price'], trade['target_price'])
    
    if price > trade['target_price']:
        print(f"   ⏭️  Skipping - price too high (${price:.3f} > ${trade['target_price']:.3f})")
        continue
    
    print(f"   Buying at: ${price:.3f} | Edge: {trade['edge']}%")
    
    try:
        # Calculate shares
        shares = trade['amount_usd'] / price
        
        order_args = OrderArgs(
            token_id=trade['token_id'],
            price=price,
            size=shares,
            side=BUY
        )
        
        signed_order = client.create_order(order_args)
        result = client.post_order(signed_order, orderType="GTC")
        
        if result and result.get('success') != False:
            order_id = result.get('orderID', result.get('order_id', 'N/A'))
            print(f"   ✅ ORDER PLACED: {shares:.2f} shares @ ${price:.3f}")
            print(f"   Cost: ${trade['amount_usd']:.2f} | Order ID: {order_id[:20]}...")
            total_invested += trade['amount_usd']
        else:
            print(f"   ❌ Failed: {result}")
            
    except Exception as e:
        print(f"   ❌ Error: {e}")
    
    print()

print(f"\n=== TOTAL INVESTED: ${total_invested:.2f} ===")
