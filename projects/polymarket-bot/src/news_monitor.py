#!/usr/bin/env python3
"""
News monitoring for Polymarket edge detection.
Monitors breaking news that could move prediction markets.
"""

import os
import json
import requests
from datetime import datetime, timedelta
from dotenv import load_dotenv

load_dotenv()

NEWSAPI_KEY = os.getenv('NEWSAPI_KEY')
NEWSAPI_BASE = 'https://newsapi.org/v2'

# Keywords to monitor for different market categories
MONITOR_KEYWORDS = {
    'trump': ['Trump', 'Donald Trump', 'President Trump', 'POTUS'],
    'fed': ['Federal Reserve', 'Fed rate', 'Jerome Powell', 'FOMC', 'interest rate'],
    'crypto': ['Bitcoin', 'BTC', 'Ethereum', 'crypto', 'cryptocurrency'],
    'iran': ['Iran', 'Tehran', 'Iranian', 'US strikes Iran'],
    'elon': ['Elon Musk', 'Tesla', 'SpaceX', 'X Corp', 'Twitter'],
    'sports': ['Super Bowl', 'NFL', 'NBA', 'NHL', 'Patriots', 'Seahawks'],
}

# High-value trigger words for mention markets
MENTION_TRIGGERS = {
    'transgender': ['transgender', 'trans', 'gender identity', 'trans athletes'],
    'tariff': ['tariff', 'tariffs', 'trade war', 'import tax'],
    'china': ['China', 'Beijing', 'Chinese', 'Xi Jinping'],
    'border': ['border', 'immigration', 'migrants', 'deportation'],
    'crypto_words': ['Bitcoin', 'crypto', 'cryptocurrency', 'digital assets'],
}


def get_top_headlines(category=None, country='us', page_size=20):
    """Get top headlines from NewsAPI"""
    params = {
        'apiKey': NEWSAPI_KEY,
        'country': country,
        'pageSize': page_size,
    }
    if category:
        params['category'] = category
    
    resp = requests.get(f'{NEWSAPI_BASE}/top-headlines', params=params)
    if resp.status_code == 200:
        return resp.json().get('articles', [])
    return []


def search_news(query, from_date=None, sort_by='publishedAt', page_size=20):
    """Search news for specific keywords"""
    if not from_date:
        from_date = (datetime.utcnow() - timedelta(hours=6)).isoformat()
    
    params = {
        'apiKey': NEWSAPI_KEY,
        'q': query,
        'from': from_date,
        'sortBy': sort_by,
        'pageSize': page_size,
        'language': 'en',
    }
    
    resp = requests.get(f'{NEWSAPI_BASE}/everything', params=params)
    if resp.status_code == 200:
        return resp.json().get('articles', [])
    return []


def check_trump_mentions(articles):
    """Check if Trump mentioned specific words in recent news"""
    triggers_found = []
    
    for article in articles:
        title = (article.get('title') or '').lower()
        desc = (article.get('description') or '').lower()
        content = title + ' ' + desc
        
        for trigger_name, keywords in MENTION_TRIGGERS.items():
            for kw in keywords:
                if kw.lower() in content and 'trump' in content:
                    triggers_found.append({
                        'trigger': trigger_name,
                        'keyword': kw,
                        'title': article.get('title'),
                        'url': article.get('url'),
                        'published': article.get('publishedAt'),
                    })
                    break
    
    return triggers_found


def scan_breaking_news():
    """Main function to scan for market-moving news"""
    results = {
        'timestamp': datetime.utcnow().isoformat(),
        'alerts': [],
        'trump_triggers': [],
        'headlines': {},
    }
    
    print(f"=== NEWS SCAN: {datetime.now().strftime('%Y-%m-%d %H:%M')} ===\n")
    
    # 1. Get top headlines
    headlines = get_top_headlines(page_size=30)
    results['headlines']['general'] = len(headlines)
    
    # 2. Check for Trump-related news
    trump_news = search_news('Trump', page_size=30)
    results['headlines']['trump'] = len(trump_news)
    
    if trump_news:
        print(f"📢 TRUMP NEWS ({len(trump_news)} articles)")
        triggers = check_trump_mentions(trump_news)
        results['trump_triggers'] = triggers
        
        if triggers:
            print(f"   🚨 MENTION TRIGGERS FOUND:")
            for t in triggers[:5]:
                print(f"      - {t['trigger'].upper()}: {t['title'][:60]}...")
        
        # Show latest Trump headlines
        for article in trump_news[:3]:
            print(f"   • {article.get('title', 'N/A')[:70]}")
        print()
    
    # 3. Check Fed/economic news
    fed_news = search_news('Federal Reserve OR interest rate OR FOMC', page_size=10)
    results['headlines']['fed'] = len(fed_news)
    
    if fed_news:
        print(f"🏦 FED/ECONOMIC NEWS ({len(fed_news)} articles)")
        for article in fed_news[:3]:
            print(f"   • {article.get('title', 'N/A')[:70]}")
        print()
    
    # 4. Check crypto news
    crypto_news = search_news('Bitcoin OR Ethereum OR crypto', page_size=10)
    results['headlines']['crypto'] = len(crypto_news)
    
    if crypto_news:
        print(f"₿ CRYPTO NEWS ({len(crypto_news)} articles)")
        for article in crypto_news[:3]:
            print(f"   • {article.get('title', 'N/A')[:70]}")
        print()
    
    # 5. Check Iran news (for strike markets)
    iran_news = search_news('Iran US military OR Iran strike OR Tehran', page_size=10)
    results['headlines']['iran'] = len(iran_news)
    
    if iran_news:
        print(f"🇮🇷 IRAN NEWS ({len(iran_news)} articles)")
        for article in iran_news[:3]:
            print(f"   • {article.get('title', 'N/A')[:70]}")
        print()
    
    # 6. Check Elon Musk news
    elon_news = search_news('Elon Musk', page_size=10)
    results['headlines']['elon'] = len(elon_news)
    
    if elon_news:
        print(f"🚀 ELON NEWS ({len(elon_news)} articles)")
        for article in elon_news[:3]:
            print(f"   • {article.get('title', 'N/A')[:70]}")
        print()
    
    # 7. Generate alerts for high-priority items
    alerts = []
    
    # Alert if Trump mentioned transgender
    transgender_triggers = [t for t in results['trump_triggers'] if t['trigger'] == 'transgender']
    if transgender_triggers:
        alerts.append({
            'priority': 'HIGH',
            'market': 'Trump "Transgender" mention',
            'signal': 'BUY YES - Trump mentioned transgender in news',
            'articles': transgender_triggers[:3]
        })
    
    results['alerts'] = alerts
    
    if alerts:
        print("=" * 50)
        print("🚨 TRADING ALERTS")
        print("=" * 50)
        for alert in alerts:
            print(f"[{alert['priority']}] {alert['market']}")
            print(f"   Signal: {alert['signal']}")
        print()
    
    return results


def format_telegram_update(results):
    """Format results for Telegram message"""
    msg = f"📰 *News Scan* - {datetime.now().strftime('%H:%M')}\n\n"
    
    # Headlines summary
    msg += "*Headlines:*\n"
    for cat, count in results['headlines'].items():
        if count > 0:
            msg += f"• {cat.title()}: {count}\n"
    
    # Alerts
    if results['alerts']:
        msg += "\n🚨 *ALERTS:*\n"
        for alert in results['alerts']:
            msg += f"• [{alert['priority']}] {alert['signal']}\n"
    
    # Trump triggers
    if results['trump_triggers']:
        msg += "\n📢 *Trump Mention Triggers:*\n"
        for t in results['trump_triggers'][:3]:
            msg += f"• {t['trigger'].upper()}\n"
    
    return msg


if __name__ == '__main__':
    if not NEWSAPI_KEY:
        print("ERROR: NEWSAPI_KEY not set in .env")
        exit(1)
    
    results = scan_breaking_news()
    
    # Print summary
    print("=" * 50)
    print("SUMMARY")
    print("=" * 50)
    print(f"Total categories scanned: {len(results['headlines'])}")
    print(f"Trump triggers found: {len(results['trump_triggers'])}")
    print(f"Trading alerts: {len(results['alerts'])}")
    
    # Save results
    with open('/tmp/news_scan_latest.json', 'w') as f:
        json.dump(results, f, indent=2, default=str)
    print(f"\nResults saved to /tmp/news_scan_latest.json")
