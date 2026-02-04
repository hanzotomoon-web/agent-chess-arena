"""
Data Sources for Sports Betting

APIs and sources to get real odds/stats for comparison with Polymarket.
"""

# =============================================================================
# FREE APIs (No key required)
# =============================================================================

ODDS_APIS = {
    # The Odds API - Compare Vegas odds
    "the_odds_api": {
        "url": "https://api.the-odds-api.com/v4/sports/{sport}/odds",
        "docs": "https://the-odds-api.com/",
        "free_tier": "500 requests/month",
        "needs_key": True
    },
    
    # ESPN (limited, no official API)
    "espn": {
        "scores": "https://site.api.espn.com/apis/site/v2/sports/{sport}/{league}/scoreboard",
        "needs_key": False
    }
}

SPORTS_DATA_APIS = {
    # SportsDataIO
    "sportsdataio": {
        "url": "https://api.sportsdata.io/v3/{sport}/scores/json/",
        "needs_key": True,
        "free_tier": "1000 requests/month"
    }
}

# =============================================================================
# FREE ENDPOINTS (ESPN undocumented API)
# =============================================================================

ESPN_ENDPOINTS = {
    "nfl_scoreboard": "https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard",
    "nfl_teams": "https://site.api.espn.com/apis/site/v2/sports/football/nfl/teams",
    "nba_scoreboard": "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard",
    "mlb_scoreboard": "https://site.api.espn.com/apis/site/v2/sports/baseball/mlb/scoreboard",
}

# =============================================================================
# NEWS/CONTEXT SOURCES
# =============================================================================

NEWS_SOURCES = {
    "google_news_rss": "https://news.google.com/rss/search?q={query}",
    "reddit_json": "https://www.reddit.com/r/{subreddit}/search.json?q={query}&sort=new",
}


def get_espn_scores(sport="football", league="nfl"):
    """Get live scores from ESPN's unofficial API"""
    import requests
    url = f"https://site.api.espn.com/apis/site/v2/sports/{sport}/{league}/scoreboard"
    resp = requests.get(url, timeout=10)
    return resp.json() if resp.status_code == 200 else None


def get_nfl_games():
    """Get current NFL games and scores"""
    data = get_espn_scores("football", "nfl")
    if not data:
        return []
    
    games = []
    for event in data.get("events", []):
        game = {
            "name": event.get("name"),
            "date": event.get("date"),
            "status": event.get("status", {}).get("type", {}).get("name"),
            "competitors": []
        }
        
        for comp in event.get("competitions", [{}])[0].get("competitors", []):
            game["competitors"].append({
                "team": comp.get("team", {}).get("displayName"),
                "score": comp.get("score"),
                "home": comp.get("homeAway") == "home"
            })
        
        games.append(game)
    
    return games


if __name__ == "__main__":
    print("Testing ESPN API...")
    games = get_nfl_games()
    for g in games:
        print(f"  {g['name']} - {g['status']}")
