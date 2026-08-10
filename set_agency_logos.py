"""One-time script: sets logo_url for every agency that has a website set,
using Google's favicon service (no signup, no API key needed).

Note: this is a widely-used but UNOFFICIAL Google endpoint (not a
documented/guaranteed API) - extremely stable in practice for years, but
worth knowing if logos ever stop loading site-wide. If that ever happens,
Logo.dev (Clearbit's official successor) is the documented alternative -
just ask and I'll switch the script over to it.

Only sets a favicon-quality icon (16-128px, not a real brand logo) - fine
for now, easy to upgrade later once agencies are real businesses with
their own uploaded logos via the dashboard's Logo URL field.

Run once from the project root:
    python set_agency_logos.py

Safe to re-run any time - it will just refresh every agency's logo_url
again with the same computed value.
"""
from urllib.parse import urlparse

from database import SessionLocal
import models


def domain_from_url(url):
    """Extracts a bare domain from a website URL, e.g.
    'https://www.example.ch/en' -> 'example.ch'. Returns None if there's
    no usable website set."""
    if not url or not url.strip():
        return None
    url = url.strip()
    if not url.startswith("http://") and not url.startswith("https://"):
        url = "https://" + url
    parsed = urlparse(url)
    host = parsed.netloc or parsed.path
    if host.startswith("www."):
        host = host[4:]
    host = host.split("/")[0].split(":")[0]  # strip any stray path/port
    return host or None


def main():
    db = SessionLocal()
    try:
        agencies = db.query(models.Agency).all()
        updated = []
        skipped = []
        for agency in agencies:
            domain = domain_from_url(agency.website)
            if not domain:
                skipped.append(agency.name)
                continue
            agency.logo_url = f"https://www.google.com/s2/favicons?domain={domain}&sz=128"
            updated.append(agency.name)
        db.commit()

        print(f"Updated logo_url for {len(updated)} agencies:")
        for name in updated:
            print(f"  - {name}")

        if skipped:
            print(f"\nSkipped {len(skipped)} agencies with no website set:")
            for name in skipped:
                print(f"  - {name}")
    finally:
        db.close()


if __name__ == "__main__":
    main()