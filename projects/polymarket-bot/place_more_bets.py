#!/usr/bin/env python3
"""Place more bets on NHL games and other markets"""

import os
import json
import requests
from dotenv import load_dotenv
from py_clob_client.client import ClobClient
from py_clob_client.clob_types import OrderArgs, ApiCreds
from py_clob_client.order_builder.constants import BUY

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

print("=== PLACING MORE BETS ===\n")

# Get markets
resp = requests.get('https://gamma-api.polymarket.com/markets', params={
    'closed': 'false',
    'limit': 100,
    'order': 'volume24hr',
    'ascending': 'false'
})
markets = resp.json()

# Markets to bet on with ESPN comparisons
bets_to_place = [
    {
        'search': 'Bruins vs. Panthers',
        'team': 'Panthers',
        'espn_implied': 0.608,  # -155 ML
        'amount': 12
    },
    {
        'search': 'Wild vs. Predators',
        'team': 'Wild',
        'espn_implied': 0.556,  # -125 ML
        'amount': 10
    },
    {
        'search': 'Oilers',  # vs Flames
        'team': 'Oilers',
        'espn_implied': 0.574,  # -135 ML
        'amount': 10
    },
    {
        'search': 'Stars',  # vs Blues
        'team': 'Stars',
        'espn_implied': 0.685,  # -218 ML
        'amount': 8
    }
]

total_invested = 0

for bet in bets_to_place:
    for m in markets:
        if bet['search'] in m.get('question', ''):
            q = m.get('question', '')
            outcomes = m.get('outcomes', '[]')
            prices = m.get('outcomePrices', '[]')
            clob_ids = m.get('clobTokenIds', '[]')
            
            if isinstance(outcomes, str):
                outcomes = json.loads(outcomes)
                prices = json.loads(prices)
                clob_ids = json.loads(clob_ids)
            
            # Find team index
            team_idx = 0
            for i, out in enumerate(outcomes):
                if bet['team'] in out:
                    team_idx = i
                    break
            
            poly_price = float(prices[team_idx])
            espn_implied = bet['espn_implied']
            edge_pct = (espn_implied - poly_price) * 100
            
            print(f"🏒 {q}")
            print(f"   {outcomes[team_idx]}: Poly {poly_price*100:.1f}% | ESPN {espn_implied*100:.1f}%")
            print(f"   Edge: {edge_pct:+.1f}%")
            
            if edge_pct > 1.0:  # At least 1% edge for NHL
                token_id = clob_ids[team_idx]
                shares = bet['amount'] / poly_price
                
                try:
                    order_args = OrderArgs(
                        token_id=token_id,
                        price=poly_price,
                        size=shares,
                        side=BUY
                    )
                    
                    signed_order = client.create_order(order_args)
                    result = client.post_order(signed_order, orderType="GTC")
                    
                    if result and result.get('success') != False:
                        print(f"   ✅ BET PLACED: {shares:.2f} shares @ ${poly_price:.3f}")
                        print(f"   Cost: ${bet['amount']:.2f}")
                        total_invested += bet['amount']
                    else:
                        print(f"   ❌ Failed: {result}")
                except Exception as e:
                    print(f"   ❌ Error: {e}")
            else:
                print(f"   ⏭️  Edge too small ({edge_pct:.1f}%), skipping")
            
            print()
            break

print(f"\n=== TOTAL ADDITIONAL INVESTED: ${total_invested:.2f} ===")

# Summary of all open orders
print("\n=== ALL OPEN ORDERS ===")
orders = client.get_orders()
open_orders = [o for o in orders if o.get('status', '').lower() in ['live', 'open']]
total_pending = 0
for o in open_orders:
    size = float(o.get('original_size', o.get('size', 0)))
    price = float(o.get('price', 0))
    cost = size * price
    total_pending += cost
    print(f"  BUY {size:.2f} @ ${price:.3f} = ${cost:.2f}")

print(f"\nTotal in Open Orders: ${total_pending:.2f}")
