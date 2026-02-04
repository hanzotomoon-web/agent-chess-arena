#!/usr/bin/env python3
"""Place NHL hockey bets based on ESPN vs Polymarket edge analysis"""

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

print("=== SCANNING NHL MARKETS ON POLYMARKET ===\n")

# Get all NHL markets
resp = requests.get('https://gamma-api.polymarket.com/markets', params={
    'closed': 'false',
    'limit': 100,
    'order': 'volume24hr',
    'ascending': 'false'
})

markets = resp.json()

# NHL team keywords
nhl_teams = ['Red Wings', 'Utah', 'Avalanche', 'Sharks', 'Golden Knights', 'Canucks', 
             'Panthers', 'Bruins', 'Stars', 'Blues', 'Oilers', 'Flames', 'Wild', 'Predators',
             'Jets', 'Canadiens', 'Blue Jackets', 'Blackhawks', 'Kings', 'Kraken']

nhl_markets = []
for m in markets:
    q = m.get('question', '')
    if any(team in q for team in nhl_teams) and 'vs.' in q:
        outcomes = m.get('outcomes', '[]')
        prices = m.get('outcomePrices', '[]')
        clob_ids = m.get('clobTokenIds', '[]')
        
        if isinstance(outcomes, str):
            outcomes = json.loads(outcomes)
            prices = json.loads(prices)
            clob_ids = json.loads(clob_ids)
        
        nhl_markets.append({
            'question': q,
            'outcomes': outcomes,
            'prices': [float(p) for p in prices],
            'clob_ids': clob_ids,
            'volume': float(m.get('volume24hr', 0) or 0),
            'liquidity': float(m.get('liquidityClob', 0) or 0)
        })

print(f"Found {len(nhl_markets)} NHL markets\n")

# ESPN odds comparison (from API call)
# Red Wings @ Utah: Utah -135 (57.4% implied)
# Avalanche vs Sharks: COL -278 (73.5% implied)
# Vegas vs Canucks: VGK -298 (75% implied)

edges = [
    {
        'match': 'Utah',
        'team': 'Utah',
        'espn_implied': 0.574,
        'bet_amount': 10
    },
    {
        'match': 'Avalanche',
        'team': 'Avalanche',
        'espn_implied': 0.735,
        'bet_amount': 8
    }
]

total_invested = 0

for edge in edges:
    for market in nhl_markets:
        if edge['match'] in market['question']:
            print(f"🏒 {market['question']}")
            print(f"   Volume: ${market['volume']:,.0f} | Liquidity: ${market['liquidity']:,.0f}")
            
            # Find the team index
            team_idx = 0
            for i, out in enumerate(market['outcomes']):
                if edge['team'] in out:
                    team_idx = i
                    break
            
            poly_price = market['prices'][team_idx]
            espn_implied = edge['espn_implied']
            edge_pct = (espn_implied - poly_price) * 100
            
            print(f"   {market['outcomes'][team_idx]}: Polymarket {poly_price*100:.1f}% | ESPN {espn_implied*100:.1f}%")
            print(f"   Edge: {edge_pct:+.1f}%")
            
            if edge_pct > 1.5:  # At least 1.5% edge
                token_id = market['clob_ids'][team_idx]
                shares = edge['bet_amount'] / poly_price
                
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
                        print(f"   Cost: ${edge['bet_amount']:.2f}")
                        total_invested += edge['bet_amount']
                    else:
                        print(f"   ❌ Failed: {result}")
                except Exception as e:
                    print(f"   ❌ Error: {e}")
            else:
                print(f"   ⏭️  Edge too small, skipping")
            
            print()
            break

print(f"\n=== TOTAL NHL INVESTED: ${total_invested:.2f} ===")
