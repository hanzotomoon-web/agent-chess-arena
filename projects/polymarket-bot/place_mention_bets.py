#!/usr/bin/env python3
"""Place Trump mention market bets"""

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

api_creds = ApiCreds(
    api_key=os.getenv('POLY_API_KEY'),
    api_secret=os.getenv('POLY_SECRET'),
    api_passphrase=os.getenv('POLY_PASSPHRASE')
)
client.set_api_creds(api_creds)

print("=== PLACING MENTION MARKET BETS ===\n")

# Get current market data
def get_market_info(slug):
    resp = requests.get('https://gamma-api.polymarket.com/markets', params={
        'slug': slug,
        'limit': 1
    })
    markets = resp.json()
    return markets[0] if markets else None

# Trump "Transgender" market - high probability he says it based on recent news
# He mentioned it in Iowa on Jan 27, trans topics in news Feb 2-3
market = get_market_info('will-trump-say-transgender-this-week-february-8')
if not market:
    # Try searching
    resp = requests.get('https://gamma-api.polymarket.com/markets', params={
        'closed': 'false',
        'limit': 100
    })
    for m in resp.json():
        if 'Transgender' in m.get('question', '') and 'February 8' in m.get('question', ''):
            market = m
            break

if market:
    outcomes = market.get('outcomes', '[]')
    prices = market.get('outcomePrices', '[]')
    clob_ids = market.get('clobTokenIds', '[]')
    
    if isinstance(outcomes, str):
        outcomes = json.loads(outcomes)
        prices = json.loads(prices)
        clob_ids = json.loads(clob_ids)
    
    yes_price = float(prices[0])
    yes_token = clob_ids[0]
    
    print(f"📢 Trump says 'Transgender' by Feb 8")
    print(f"   Current YES price: ${yes_price:.3f}")
    print(f"   Analysis: Trump spoke about trans in Iowa (Jan 27), trans news Feb 2-3")
    print(f"   Edge estimate: ~15-20% (should be ~70% not 52%)")
    
    # Bet $15 on YES
    bet_amount = 15
    shares = bet_amount / yes_price
    
    try:
        order_args = OrderArgs(
            token_id=yes_token,
            price=yes_price,
            size=shares,
            side=BUY
        )
        
        signed_order = client.create_order(order_args)
        result = client.post_order(signed_order, orderType="GTC")
        
        if result and result.get('success') != False:
            print(f"   ✅ ORDER PLACED: {shares:.2f} shares @ ${yes_price:.3f}")
            print(f"   Cost: ${bet_amount:.2f}")
            print(f"   Potential return: ${shares:.2f} if YES wins")
        else:
            print(f"   ❌ Failed: {result}")
    except Exception as e:
        print(f"   ❌ Error: {e}")
else:
    print("Could not find Transgender market")

print("\n" + "="*50 + "\n")

# Check orders status
print("=== CHECKING ORDER STATUS ===")
try:
    orders = client.get_orders()
    open_orders = [o for o in orders if o.get('status') in ['live', 'open', 'LIVE', 'OPEN']]
    print(f"Open orders: {len(open_orders)}")
    for order in open_orders[:10]:
        print(f"  {order.get('side')} {order.get('original_size', order.get('size'))} @ ${order.get('price')}")
except Exception as e:
    print(f"Could not get orders: {e}")
