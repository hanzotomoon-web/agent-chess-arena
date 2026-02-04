#!/usr/bin/env python3
"""Place high-probability bond trades for quick returns"""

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

print("=== PLACING HIGH-PROBABILITY BONDS ===\n")

# Get markets
resp = requests.get('https://gamma-api.polymarket.com/markets', params={
    'closed': 'false',
    'limit': 100,
    'order': 'volume24hr',
    'ascending': 'false'
})
markets = resp.json()

# Bonds to place (high confidence NO positions)
bonds = [
    {
        'search': 'Iran by February 5',
        'side': 'NO',  # 98%+ NO
        'max_price': 0.985,
        'amount': 20,
        'reason': 'No strike imminent, resolves today'
    },
    {
        'search': '280-299 tweets',
        'side': 'NO',  # ~92% NO
        'max_price': 0.93,
        'amount': 15,
        'reason': 'Elon tweet count unlikely in this range'
    },
]

total_invested = 0

for bond in bonds:
    for m in markets:
        if bond['search'] in m.get('question', ''):
            q = m.get('question', '')
            outcomes = m.get('outcomes', '[]')
            prices = m.get('outcomePrices', '[]')
            clob_ids = m.get('clobTokenIds', '[]')
            
            if isinstance(outcomes, str):
                outcomes = json.loads(outcomes)
                prices = json.loads(prices)
                clob_ids = json.loads(clob_ids)
            
            # Get the right side
            side_idx = 1 if bond['side'] == 'NO' else 0
            price = float(prices[side_idx])
            token_id = clob_ids[side_idx]
            
            print(f"💰 {q[:60]}...")
            print(f"   {bond['side']} @ {price*100:.1f}%")
            print(f"   Reason: {bond['reason']}")
            
            if price > bond['max_price']:
                print(f"   ⏭️  Price too high ({price:.3f} > {bond['max_price']:.3f})")
                print()
                break
            
            # Calculate return
            expected_return = (1 - price) / price * 100
            print(f"   Expected return: {expected_return:.1f}%")
            
            shares = bond['amount'] / price
            
            try:
                order_args = OrderArgs(
                    token_id=token_id,
                    price=price,
                    size=shares,
                    side=BUY
                )
                
                signed_order = client.create_order(order_args)
                result = client.post_order(signed_order, orderType="GTC")
                
                if result and result.get('success') != False:
                    print(f"   ✅ BOND PLACED: {shares:.2f} shares @ ${price:.3f}")
                    print(f"   Cost: ${bond['amount']:.2f} | Expected payout: ${shares:.2f}")
                    total_invested += bond['amount']
                else:
                    print(f"   ❌ Failed: {result}")
            except Exception as e:
                print(f"   ❌ Error: {e}")
            
            print()
            break

print(f"\n=== TOTAL BONDS PLACED: ${total_invested:.2f} ===")
