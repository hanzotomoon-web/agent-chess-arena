"""
Probability Estimation Engine for Mention Markets

Estimates the likelihood that a politician will say a specific word
based on:
1. Historical word frequency (base rate)
2. Current news correlation
3. Speech schedule
4. Market mispricing signals
"""

import os
import re
import json
from typing import Optional, Dict, List, Tuple
from dataclasses import dataclass
from datetime import datetime, timedelta
from rich.console import Console

console = Console()

# =============================================================================
# WORD CATEGORIES - Based on Trump's typical speech patterns
# =============================================================================

# Words he says in almost every speech
ALWAYS_WORDS = {
    "maga", "make america great again", "great", "tremendous", "beautiful",
    "incredible", "amazing", "fantastic", "wonderful", "america", "american",
    "country", "people", "win", "winning", "big", "huge", "best", "ever",
    "love", "god", "bless", "thank", "president", "united states"
}

# Words he uses frequently when discussing specific topics
COMMON_TOPIC_WORDS = {
    # Immigration
    "border": 0.7, "wall": 0.6, "immigration": 0.6, "illegal": 0.6, "migrant": 0.5,
    # Economy  
    "economy": 0.7, "jobs": 0.7, "tax": 0.6, "inflation": 0.5, "tariff": 0.5,
    # Politics
    "democrat": 0.7, "republican": 0.6, "biden": 0.6, "kamala": 0.4, "pelosi": 0.3,
    "obama": 0.3, "clinton": 0.3,
    # Military/Foreign
    "military": 0.5, "china": 0.6, "russia": 0.4, "ukraine": 0.4, "iran": 0.3,
    # Media
    "fake news": 0.6, "media": 0.5, "cnn": 0.3, "press": 0.5,
    # Current hot topics (2026)
    "tiktok": 0.4, "transgender": 0.3, "ai": 0.3, "bitcoin": 0.2, "crypto": 0.2,
}

# Rare/unusual words - low base rate unless news-driven
RARE_WORDS = {
    "penguin", "tango", "discombobulator", "magnet", "armada", "hellhole",
    "nutjob", "statuary marble", "antifa", "nicki"
}


@dataclass
class ProbabilityEstimate:
    """Result of probability estimation"""
    word: str
    base_rate: float
    news_multiplier: float
    schedule_factor: float
    final_probability: float
    confidence: float
    reasoning: str


class ProbabilityEngine:
    """
    Estimates probability of mention market outcomes.
    """
    
    def __init__(self):
        self.news_cache: Dict[str, Tuple[float, datetime]] = {}
        self.speech_schedule: List[Dict] = []
    
    def estimate(
        self, 
        word: str, 
        market_price: float,
        end_date: Optional[str] = None
    ) -> ProbabilityEstimate:
        """
        Estimate probability that the word will be said.
        
        Args:
            word: The word/phrase to check
            market_price: Current market YES price
            end_date: When the market resolves
            
        Returns:
            ProbabilityEstimate with our prediction
        """
        word_lower = word.lower().strip()
        reasoning_parts = []
        
        # 1. Get base rate from word category
        base_rate = self._get_base_rate(word_lower)
        reasoning_parts.append(f"Base rate: {base_rate:.0%}")
        
        # 2. Check news correlation
        news_multiplier = self._get_news_multiplier(word_lower)
        reasoning_parts.append(f"News multiplier: {news_multiplier:.1f}x")
        
        # 3. Speech schedule factor
        schedule_factor = self._get_schedule_factor(end_date)
        reasoning_parts.append(f"Schedule factor: {schedule_factor:.1f}x")
        
        # 4. Calculate raw probability
        raw_prob = base_rate * news_multiplier * schedule_factor
        
        # 5. Clamp to reasonable bounds
        final_prob = max(0.05, min(0.95, raw_prob))
        
        # 6. Calculate confidence based on how much data we have
        confidence = self._calculate_confidence(word_lower, news_multiplier)
        
        # 7. Check for market mispricing
        edge = final_prob - market_price
        if abs(edge) > 0.15:
            reasoning_parts.append(f"⚡ Edge: {edge:+.0%}")
        
        reasoning = " | ".join(reasoning_parts)
        
        return ProbabilityEstimate(
            word=word,
            base_rate=base_rate,
            news_multiplier=news_multiplier,
            schedule_factor=schedule_factor,
            final_probability=final_prob,
            confidence=confidence,
            reasoning=reasoning
        )
    
    def _get_base_rate(self, word: str) -> float:
        """Get base probability from word category"""
        
        # Check if it's a word he always says
        for always_word in ALWAYS_WORDS:
            if always_word in word or word in always_word:
                return 0.90
        
        # Check common topic words
        for topic_word, prob in COMMON_TOPIC_WORDS.items():
            if topic_word in word or word in topic_word:
                return prob
        
        # Check if it's known to be rare
        for rare_word in RARE_WORDS:
            if rare_word in word or word in rare_word:
                return 0.10
        
        # Unknown word - assume moderate-low probability
        return 0.25
    
    def _get_news_multiplier(self, word: str) -> float:
        """
        Check if word is in recent news headlines.
        Returns multiplier (1.0 = neutral, >1 = boost, <1 = decrease)
        """
        # Check cache first (valid for 1 hour)
        if word in self.news_cache:
            cached_mult, cached_time = self.news_cache[word]
            if datetime.now() - cached_time < timedelta(hours=1):
                return cached_mult
        
        # TODO: Implement actual news API search
        # For now, use heuristics based on known current events
        
        # Hot topics in early 2026 (update these periodically)
        HOT_TOPICS = {
            "tiktok": 1.5,      # TikTok ban discussions
            "tariff": 1.4,     # Trade war
            "china": 1.3,
            "border": 1.3,
            "immigration": 1.3,
            "transgender": 1.2,
            "ai": 1.2,
            "bitcoin": 1.1,
            "ukraine": 1.1,
        }
        
        multiplier = 1.0
        for topic, mult in HOT_TOPICS.items():
            if topic in word or word in topic:
                multiplier = max(multiplier, mult)
        
        self.news_cache[word] = (multiplier, datetime.now())
        return multiplier
    
    def _get_schedule_factor(self, end_date: Optional[str]) -> float:
        """
        Adjust probability based on number of speeches scheduled.
        More speeches = more chances to say the word.
        """
        if not end_date:
            return 1.0
        
        try:
            end = datetime.fromisoformat(end_date.replace('Z', '+00:00'))
            now = datetime.now(end.tzinfo) if end.tzinfo else datetime.now()
            days_remaining = (end - now).days
        except:
            days_remaining = 7  # Default to 1 week
        
        # Assume ~3-4 public appearances per week
        # Weekly markets have more "chances" than daily
        if days_remaining <= 1:
            return 0.7  # Only 1 day left
        elif days_remaining <= 3:
            return 0.9
        elif days_remaining <= 7:
            return 1.0  # Full week
        elif days_remaining <= 14:
            return 1.1  # Two weeks
        else:
            return 1.2  # Monthly - many chances
    
    def _calculate_confidence(self, word: str, news_mult: float) -> float:
        """
        Calculate our confidence in the estimate.
        Higher confidence = more certain about our edge.
        """
        confidence = 0.5  # Start at 50%
        
        # More confident about words we have data for
        if any(w in word for w in ALWAYS_WORDS):
            confidence += 0.3
        elif any(w in word for w in COMMON_TOPIC_WORDS):
            confidence += 0.2
        
        # More confident if news supports it
        if news_mult > 1.2:
            confidence += 0.15
        elif news_mult < 0.8:
            confidence += 0.1  # Also confident it WON'T be said
        
        return min(0.9, confidence)
    
    def analyze_market(
        self, 
        question: str, 
        market_price: float,
        end_date: Optional[str] = None
    ) -> Optional[ProbabilityEstimate]:
        """
        Analyze a market question and estimate probability.
        
        Args:
            question: Full market question (e.g., 'Will Trump say "TikTok" this week?')
            market_price: Current YES price
            end_date: Resolution date
        """
        # Extract the word from the question
        word = self._extract_word(question)
        if not word:
            return None
        
        return self.estimate(word, market_price, end_date)
    
    def _extract_word(self, question: str) -> Optional[str]:
        """Extract the target word from a market question"""
        # Pattern: 'Will X say "WORD" ...'
        match = re.search(r'["\']([^"\']+)["\']', question)
        if match:
            return match.group(1)
        
        # Pattern: 'Will X say WORD or WORD2'
        match = re.search(r'say\s+(\w+)', question, re.IGNORECASE)
        if match:
            return match.group(1)
        
        return None
    
    def display_estimate(self, estimate: ProbabilityEstimate, market_price: float):
        """Display estimate in a nice format"""
        edge = estimate.final_probability - market_price
        edge_color = "green" if edge > 0.15 else "red" if edge < -0.15 else "yellow"
        
        console.print(f"\n[bold]📊 {estimate.word}[/bold]")
        console.print(f"   Market: {market_price:.0%} | Ours: {estimate.final_probability:.0%}")
        console.print(f"   [{edge_color}]Edge: {edge:+.0%}[/{edge_color}] | Confidence: {estimate.confidence:.0%}")
        console.print(f"   [dim]{estimate.reasoning}[/dim]")


def main():
    """Demo the probability engine"""
    console.print("[bold magenta]🧠 Probability Engine Demo[/bold magenta]\n")
    
    engine = ProbabilityEngine()
    
    # Test cases
    test_cases = [
        ("Will Trump say \"MAGA\" this week?", 0.95),
        ("Will Trump say \"TikTok\" this week?", 0.45),
        ("Will Trump say \"Penguin\" in February?", 0.15),
        ("Will Trump say \"Kamala\" this week?", 0.25),
        ("Will Trump say \"Transgender\" this week?", 0.50),
        ("Will Trump say \"Tariff\" this week?", 0.60),
    ]
    
    for question, market_price in test_cases:
        estimate = engine.analyze_market(question, market_price)
        if estimate:
            engine.display_estimate(estimate, market_price)


if __name__ == "__main__":
    main()
