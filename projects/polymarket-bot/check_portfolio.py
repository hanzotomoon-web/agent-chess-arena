#!/usr/bin/env python3
"""Check portfolio positions and P&L, identify 50%+ gains to sell"""

import os
import json
import requests
from dotenv import load_dotenv
from py_clob_client.client import ClobClient
from py_clob_client.clob_types import OrderArgs, ApiCreds
from py_clob_client.order_builder.constants import SELL

load_dotenv()

client = ClobClient(
    host='https://clob.polymarket.com',
    key=os.getenv('PRIVATE_KEY'),
    chain_id=137,
    signature_type=1,
    funder=os.getenv('FUNDER_ADDRESS')
)

api_creds = ApiCreds(
    api_key=os.getenv('POLY_API_KEY'),
    api_secret=os.getenv('POLY_SECRET'),
    api_passphrase=os.getenv('POLY_PASSPHRASE')
)
client.set_api_creds(api_creds)

# Get all trades to calculate positions
trades = client.get_trades()

print("=== PORTFOLIO POSITIONS ===\n")

# Group by asset_id
positions = {}
for t in trades:
    asset = t.get('asset_id', 'unknown')
    side = t.get('side', 'BUY')
    size = float(t.get('size', 0))
    price = float(t.get('price', 0))
    
    if asset not in positions:
        positions[asset] = {'size': 0, 'cost': 0, 'trades': []}
    
    if side == 'BUY':
        positions[asset]['size'] += size
        positions[asset]['cost'] += size * price
    else:
        positions[asset]['size'] -= size
        positions[asset]['cost'] -= size * price
    
    positions[asset]['trades'].append({'side': side, 'size': size, 'price': price})

# Get current prices for each position
print("Fetching current market prices...\n")

# Get all markets for price lookup
resp = requests.get('https://gamma-api.polymarket.com/markets', params={
    'closed': 'false',
    'limit': 200
})
markets = resp.json()

# Build token -> market name lookup
token_to_market = {}
for m in markets:
    clob_ids = m.get('clobTokenIds', '[]')
    outcomes = m.get('outcomes', '[]')
    prices = m.get('outcomePrices', '[]')
    
    if isinstance(clob_ids, str):
        clob_ids = json.loads(clob_ids)
        outcomes = json.loads(outcomes)
        prices = json.loads(prices)
    
    for i, token in enumerate(clob_ids):
        token_to_market[token] = {
            'question': m.get('question', 'Unknown'),
            'outcome': outcomes[i] if i < len(outcomes) else 'Unknown',
            'current_price': float(prices[i]) if i < len(prices) else 0
        }

total_cost = 0
total_value = 0
positions_to_sell = []

for asset, pos in positions.items():
    if pos['size'] <= 0.01:  # Skip dust
        continue
    
    avg_price = pos['cost'] / pos['size'] if pos['size'] > 0 else 0
    
    market_info = token_to_market.get(asset, {})
    question = market_info.get('question', 'Unknown market')[:50]
    outcome = market_info.get('outcome', '?')
    current_price = market_info.get('current_price', avg_price)
    
    current_value = pos['size'] * current_price
    cost = pos['cost']
    pnl = current_value - cost
    pnl_pct = (pnl / cost * 100) if cost > 0 else 0
    
    total_cost += cost
    total_value += current_value
    
    status = "✅" if pnl >= 0 else "❌"
    if pnl_pct >= 50:
        status = "🚀 SELL!"
        positions_to_sell.append({
            'asset': asset,
            'size': pos['size'],
            'current_price': current_price,
            'pnl_pct': pnl_pct,
            'question': question,
            'outcome': outcome
        })
    
    print(f"{status} {question}...")
    print(f"   {outcome}: {pos['size']:.2f} shares")
    print(f"   Avg Cost: ${avg_price:.3f} | Current: ${current_price:.3f}")
    print(f"   Cost: ${cost:.2f} | Value: ${current_value:.2f} | P&L: ${pnl:+.2f} ({pnl_pct:+.1f}%)")
    print()

print("=" * 60)
print(f"TOTAL COST:  ${total_cost:.2f}")
print(f"TOTAL VALUE: ${total_value:.2f}")
print(f"TOTAL P&L:   ${total_value - total_cost:+.2f} ({(total_value - total_cost) / total_cost * 100 if total_cost > 0 else 0:+.1f}%)")
print("=" * 60)

# Sell positions with 50%+ gain
if positions_to_sell:
    print("\n=== SELLING POSITIONS WITH 50%+ GAINS ===\n")
    
    for pos in positions_to_sell:
        print(f"🔄 Selling {pos['question']}... ({pos['outcome']})")
        print(f"   {pos['size']:.2f} shares @ ${pos['current_price']:.3f}")
        print(f"   Gain: {pos['pnl_pct']:+.1f}%")
        
        try:
            # Place sell order slightly below current price for quick fill
            sell_price = pos['current_price'] * 0.98  # 2% below to ensure fill
            
            order_args = OrderArgs(
                token_id=pos['asset'],
                price=sell_price,
                size=pos['size'],
                side=SELL
            )
            
            signed_order = client.create_order(order_args)
            result = client.post_order(signed_order, orderType="GTC")
            
            if result and result.get('success') != False:
                print(f"   ✅ SELL ORDER PLACED @ ${sell_price:.3f}")
            else:
                print(f"   ❌ Failed: {result}")
        except Exception as e:
            print(f"   ❌ Error: {e}")
        
        print()
else:
    print("\n📊 No positions with 50%+ gains to sell yet.")
