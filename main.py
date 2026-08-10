import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

from database import engine, Base
from rate_limit import limiter
from routers import agencies, leads, clients, services, reviews, quiz, admin, synonyms, advisor, profile_builder, advisor_vision, voice, projects

app = FastAPI(title="SwissAgency.io API", version="2.0.0")

# Rate limiting - a 200/minute-per-IP default applies to every route
# automatically (see rate_limit.py); specific endpoints like login/signup
# set their own stricter limit directly on top of this.
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:5174"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Serves generated files (e.g. proposal PDFs) at /static/... - the folder
# is created automatically if it doesn't exist yet, so this never fails on
# a fresh checkout where nothing has been generated.
os.makedirs("static/proposals", exist_ok=True)
app.mount("/static", StaticFiles(directory="static"), name="static")


@app.get("/")
def read_root():
    return {"message": "SwissAgency.io API v2.0 is running"}


app.include_router(agencies.router)
app.include_router(leads.router)
app.include_router(clients.router)
app.include_router(services.router)
app.include_router(services.categories_router)
app.include_router(reviews.router)
app.include_router(quiz.router)
app.include_router(admin.router)
app.include_router(synonyms.router)
app.include_router(advisor.router)
app.include_router(profile_builder.router)
app.include_router(advisor_vision.router)
app.include_router(voice.router)
app.include_router(projects.router)