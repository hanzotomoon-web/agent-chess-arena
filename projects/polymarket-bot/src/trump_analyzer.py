#!/usr/bin/env python3
"""
Trump Speech Analyzer for Polymarket Mention Markets.

Analyzes Trump news coverage to estimate probability of keyword mentions.
Tracks: transgender, tariff, china, border, crypto, greenland, elon
"""

import os
import json
import requests
from datetime import datetime, timedelta
from collections import Counter
from dotenv import load_dotenv

load_dotenv()

NEWSAPI_KEY = os.getenv('NEWSAPI_KEY')
NEWSAPI_BASE = 'https://newsapi.org/v2'

# Keywords to track for mention markets
TRACKED_KEYWORDS = {
    'transgender': ['transgender', 'trans ', 'gender identity', 'trans athletes', 'biological male', 'biological female'],
    'tariff': ['tariff', 'tariffs', 'import tax', 'trade barrier', 'customs duty'],
    'china': ['china', 'chinese', 'beijing', 'xi jinping', 'ccp'],
    'border': ['border', 'immigration', 'migrant', 'deportation', 'illegal alien', 'wall'],
    'crypto': ['bitcoin', 'crypto', 'cryptocurrency', 'digital asset', 'btc'],
    'greenland': ['greenland', 'danish', 'denmark'],
    'elon': ['elon musk', 'musk', 'doge', 'spacex', 'tesla', 'x corp'],
}

# Historical baseline frequencies (estimated from past patterns)
BASELINE_RATES = {
    'transgender': 0.15,   # ~15% of speeches mention
    'tariff': 0.40,        # ~40% of speeches mention
    'china': 0.55,         # ~55% of speeches mention
    'border': 0.60,        # ~60% of speeches mention
    'crypto': 0.10,        # ~10% of speeches mention
    'greenland': 0.05,     # ~5% of speeches mention
    'elon': 0.25,          # ~25% of speeches mention
}


def fetch_trump_news(hours=24, page_size=100):
    """Fetch Trump-related news from NewsAPI"""
    from_date = (datetime.now(tz=None) - timedelta(hours=hours)).strftime('%Y-%m-%dT%H:%M:%S')
    
    params = {
        'apiKey': NEWSAPI_KEY,
        'q': 'Trump',
        'from': from_date,
        'sortBy': 'publishedAt',
        'pageSize': page_size,
        'language': 'en',
    }
    
    resp = requests.get(f'{NEWSAPI_BASE}/everything', params=params, timeout=15)
    if resp.status_code == 200:
        return resp.json().get('articles', [])
    print(f"NewsAPI error: {resp.status_code} - {resp.text[:100]}")
    return []


def analyze_keyword_frequency(articles):
    """Count keyword occurrences in article titles and descriptions"""
    keyword_counts = {kw: 0 for kw in TRACKED_KEYWORDS}
    keyword_articles = {kw: [] for kw in TRACKED_KEYWORDS}
    
    for article in articles:
        title = (article.get('title') or '').lower()
        desc = (article.get('description') or '').lower()
        content = (article.get('content') or '').lower()
        text = f"{title} {desc} {content}"
        
        for keyword, variants in TRACKED_KEYWORDS.items():
            for variant in variants:
                if variant.lower() in text:
                    keyword_counts[keyword] += 1
                    keyword_articles[keyword].append({
                        'title': article.get('title'),
                        'url': article.get('url'),
                        'published': article.get('publishedAt'),
                    })
                    break  # Count each article once per keyword
    
    return keyword_counts, keyword_articles


def estimate_mention_probability(keyword_counts, total_articles):
    """
    Estimate probability that Trump will mention each keyword.
    
    Uses a simple Bayesian-ish approach:
    - High news coverage of topic → higher chance Trump mentions it
    - Baseline rates from historical patterns
    - Recency boost if topic is trending
    """
    probabilities = {}
    
    for keyword, baseline in BASELINE_RATES.items():
        count = keyword_counts.get(keyword, 0)
        
        if total_articles == 0:
            probabilities[keyword] = baseline
            continue
        
        # News coverage ratio (what % of Trump news mentions this keyword)
        coverage_ratio = count / total_articles
        
        # Adjust baseline based on current news coverage
        # If keyword is in >20% of articles, boost probability
        # If keyword is in <5% of articles, reduce probability
        if coverage_ratio > 0.20:
            boost = min(0.30, (coverage_ratio - 0.20) * 1.5)
            prob = min(0.95, baseline + boost)
        elif coverage_ratio < 0.05:
            reduction = min(0.20, (0.05 - coverage_ratio) * 2)
            prob = max(0.02, baseline - reduction)
        else:
            # Slight adjustment based on coverage
            adjustment = (coverage_ratio - 0.10) * 0.5
            prob = max(0.02, min(0.95, baseline + adjustment))
        
        probabilities[keyword] = round(prob, 2)
    
    return probabilities


def format_report(keyword_counts, probabilities, keyword_articles, total_articles):
    """Format analysis into readable report"""
    lines = []
    lines.append("=" * 60)
    lines.append(f"TRUMP MENTION MARKET ANALYSIS - {datetime.now().strftime('%Y-%m-%d %H:%M')}")
    lines.append("=" * 60)
    lines.append(f"\nArticles analyzed: {total_articles}\n")
    
    lines.append("KEYWORD FREQUENCIES:")
    lines.append("-" * 40)
    for kw in sorted(keyword_counts.keys(), key=lambda k: keyword_counts[k], reverse=True):
        count = keyword_counts[kw]
        pct = (count / total_articles * 100) if total_articles > 0 else 0
        lines.append(f"  {kw.upper():15} {count:3} articles ({pct:5.1f}%)")
    
    lines.append("\nPROBABILITY ESTIMATES:")
    lines.append("-" * 40)
    for kw in sorted(probabilities.keys(), key=lambda k: probabilities[k], reverse=True):
        prob = probabilities[kw]
        baseline = BASELINE_RATES[kw]
        delta = prob - baseline
        delta_str = f"+{delta:.0%}" if delta > 0 else f"{delta:.0%}"
        lines.append(f"  {kw.upper():15} {prob:5.0%}  (baseline: {baseline:.0%}, Δ{delta_str})")
    
    lines.append("\nTRADING SIGNALS:")
    lines.append("-" * 40)
    for kw, prob in sorted(probabilities.items(), key=lambda x: abs(x[1] - BASELINE_RATES[x[0]]), reverse=True):
        baseline = BASELINE_RATES[kw]
        if prob > baseline + 0.10:
            lines.append(f"  🟢 BUY YES on '{kw}' mention market (prob {prob:.0%} > baseline {baseline:.0%})")
        elif prob < baseline - 0.10:
            lines.append(f"  🔴 BUY NO on '{kw}' mention market (prob {prob:.0%} < baseline {baseline:.0%})")
    
    lines.append("\nTOP ARTICLES BY KEYWORD:")
    lines.append("-" * 40)
    for kw in sorted(keyword_counts.keys(), key=lambda k: keyword_counts[k], reverse=True)[:3]:
        if keyword_articles[kw]:
            lines.append(f"\n  [{kw.upper()}]")
            for art in keyword_articles[kw][:2]:
                title = (art['title'] or '')[:55]
                lines.append(f"    • {title}...")
    
    return '\n'.join(lines)


def analyze():
    """Main analysis function"""
    print("Fetching Trump news...")
    articles = fetch_trump_news(hours=24, page_size=100)
    
    if not articles:
        print("No articles found or API error")
        return None
    
    print(f"Analyzing {len(articles)} articles...")
    keyword_counts, keyword_articles = analyze_keyword_frequency(articles)
    probabilities = estimate_mention_probability(keyword_counts, len(articles))
    
    report = format_report(keyword_counts, probabilities, keyword_articles, len(articles))
    print(report)
    
    # Return structured data
    return {
        'timestamp': datetime.now().isoformat(),
        'total_articles': len(articles),
        'keyword_counts': keyword_counts,
        'probabilities': probabilities,
        'baseline_rates': BASELINE_RATES,
    }


if __name__ == '__main__':
    if not NEWSAPI_KEY:
        print("ERROR: NEWSAPI_KEY not set in .env")
        exit(1)
    
    results = analyze()
    
    if results:
        # Save results
        output_path = '/tmp/trump_analysis_latest.json'
        with open(output_path, 'w') as f:
            json.dump(results, f, indent=2)
        print(f"\nResults saved to {output_path}")
