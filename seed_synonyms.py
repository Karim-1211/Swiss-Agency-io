"""
Seeds a starter set of search synonyms - phrases people actually type,
mapped to the category a plain keyword search would otherwise miss.

Safe to run more than once - skips any (term, category) pair that
already exists.

Run from your project root:
    python seed_synonyms.py
"""

from database import SessionLocal
import models

SYNONYMS = [
    # AI Chatbot
    ("chatbot", "AI Chatbot"),
    ("bot", "AI Chatbot"),
    ("customer service automation", "AI Chatbot"),
    ("live chat", "AI Chatbot"),

    # AI Automation
    ("automation", "AI Automation"),
    ("workflow", "AI Automation"),
    ("workflow automation", "AI Automation"),
    ("email automation", "AI Automation"),
    ("save time on repetitive tasks", "AI Automation"),

    # Appointment Automation
    ("booking", "Appointment Automation"),
    ("scheduling", "Appointment Automation"),
    ("appointment reminders", "Appointment Automation"),
    ("calendar", "Appointment Automation"),

    # Web Design
    ("website", "Web Design"),
    ("web design", "Web Design"),
    ("landing page", "Web Design"),
    ("new site", "Web Design"),

    # Paid Ads
    ("ads", "Paid Ads"),
    ("google ads", "Paid Ads"),
    ("advertising", "Paid Ads"),
    ("ppc", "Paid Ads"),

    # SEO
    ("google ranking", "SEO"),
    ("search engine", "SEO"),
    ("more customers online", "SEO"),
    ("get found on google", "SEO"),
    ("local seo", "SEO"),
    ("google business profile", "SEO"),

    # Social Media
    ("instagram", "Social Media"),
    ("facebook", "Social Media"),
    ("social media management", "Social Media"),
    ("content calendar", "Social Media"),

    # Artificial Intelligence
    ("ai", "Artificial Intelligence"),
    ("artificial intelligence", "Artificial Intelligence"),
    ("ai strategy", "Artificial Intelligence"),
]

db = SessionLocal()
try:
    added = 0
    for term, category in SYNONYMS:
        existing = (
            db.query(models.SearchSynonym)
            .filter(models.SearchSynonym.term == term, models.SearchSynonym.category == category)
            .first()
        )
        if existing:
            continue
        db.add(models.SearchSynonym(term=term, category=category))
        added += 1

    db.commit()
    print(f"Seeded {added} new synonym(s). {len(SYNONYMS) - added} already existed and were skipped.")
finally:
    db.close()