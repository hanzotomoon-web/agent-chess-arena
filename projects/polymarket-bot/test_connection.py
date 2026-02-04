#!/usr/bin/env python3
"""Test Polymarket connection and credentials."""

import os
from dotenv import load_dotenv
from py_clob_client.client import ClobClient

# Load from .env in same directory
load_dotenv(os.path.join(os.path.dirname(__file__), '.env'))

HOST = "https://clob.polymarket.com"
CHAIN_ID = 137  # Polygon

# Load credentials
private_key = os.getenv("PRIVATE_KEY")
funder = os.getenv("FUNDER_ADDRESS")
api_key = os.getenv("POLY_API_KEY")
api_secret = os.getenv("POLY_SECRET")
passphrase = os.getenv("POLY_PASSPHRASE")

print(f"🔑 Private Key: {private_key[:10]}...{private_key[-6:]}")
print(f"💰 Funder: {funder}")
print(f"🔐 API Key: {api_key[:12]}...")

# Create credentials dict
creds = {
    "apiKey": api_key,
    "secret": api_secret,
    "passphrase": passphrase
}

# Initialize client with L2 auth
client = ClobClient(
    host=HOST,
    chain_id=CHAIN_ID,
    key=private_key,
    creds=creds,
    signature_type=1,  # POLY_PROXY
    funder=funder
)

# Test connection - get server time
try:
    time_resp = client.get_server_time()
    print(f"\n✅ Connected to Polymarket CLOB!")
    print(f"   Server time: {time_resp}")
except Exception as e:
    print(f"\n❌ Connection error: {e}")

# Check balance/allowances
try:
    balance = client.get_balance_allowance()
    print(f"\n💵 Balance/Allowance:")
    print(f"   {balance}")
except Exception as e:
    print(f"\n⚠️ Balance check failed: {e}")

# Test fetching open orders
try:
    orders = client.get_orders()
    print(f"\n📋 Open Orders: {len(orders) if orders else 0}")
except Exception as e:
    print(f"\n⚠️ Orders check failed: {e}")

print("\n✅ Credential test complete!")
