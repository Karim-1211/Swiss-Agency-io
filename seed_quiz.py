from database import SessionLocal
import models

db = SessionLocal()

# Clear existing quiz data first
db.query(models.QuizOption).delete()
db.query(models.QuizQuestion).delete()
db.commit()

questions_data = [
    {
        "text": "What is your biggest online challenge right now?",
        "order": 1,
        "options": [
            {"text": "People can't find us on Google", "category": "SEO"},
            {"text": "Our website looks outdated or unprofessional", "category": "Web Design"},
            {"text": "We get no engagement on social media", "category": "Social Media"},
            {"text": "We run ads but they don't convert", "category": "Paid Ads"},
        ],
    },
    {
        "text": "What type of business do you run?",
        "order": 2,
        "options": [
            {"text": "Local shop, restaurant or hospitality", "category": "SEO"},
            {"text": "Professional services (clinic, lawyer, consultant)", "category": "SEO"},
            {"text": "E-commerce or online store", "category": "Paid Ads"},
            {"text": "Startup or tech company", "category": "Social Media"},
        ],
    },
    {
        "text": "Do you currently have a website?",
        "order": 3,
        "options": [
            {"text": "No website yet", "category": "Web Design"},
            {"text": "Yes, but it looks old and needs a redesign", "category": "Web Design"},
            {"text": "Yes, but it gets almost no visitors", "category": "SEO"},
            {"text": "Yes, and it works well — I need more leads", "category": "Paid Ads"},
        ],
    },
    {
        "text": "What is your monthly marketing budget?",
        "order": 4,
        "options": [
            {"text": "Under CHF 500/month", "category": "SEO"},
            {"text": "CHF 500 – 1,500/month", "category": "Social Media"},
            {"text": "CHF 1,500 – 5,000/month", "category": "Paid Ads"},
            {"text": "Over CHF 5,000/month", "category": "Paid Ads"},
        ],
    },
    {
        "text": "How quickly do you need results?",
        "order": 5,
        "options": [
            {"text": "As soon as possible — within 1 month", "category": "Paid Ads"},
            {"text": "Within 1–3 months", "category": "Social Media"},
            {"text": "I'm building for the long term, 3–6 months is fine", "category": "SEO"},
            {"text": "No rush, I want it done right", "category": "Web Design"},
        ],
    },
    {
        "text": "What outcome matters most to you?",
        "order": 6,
        "options": [
            {"text": "More visitors finding me on Google", "category": "SEO"},
            {"text": "A professional brand and modern website", "category": "Web Design"},
            {"text": "More followers and engagement on social platforms", "category": "Social Media"},
            {"text": "More direct sales and paying customers", "category": "Paid Ads"},
        ],
    },
]

for q_data in questions_data:
    question = models.QuizQuestion(text=q_data["text"], order=q_data["order"])
    db.add(question)
    db.commit()
    db.refresh(question)

    for opt_data in q_data["options"]:
        option = models.QuizOption(
            text=opt_data["text"],
            category=opt_data["category"],
            question_id=question.id,
        )
        db.add(option)

db.commit()
db.close()

print("Quiz seeded successfully — 6 questions, 24 options.")