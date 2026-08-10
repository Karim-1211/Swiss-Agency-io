"""Shared rate limiter instance.

Defined in its own module (not in main.py) so router files can import it
and apply per-endpoint limits without a circular import - main.py already
imports the routers, so the routers can't import the limiter back from
main.py.

Default limit (200/minute per IP) applies automatically to every route as
a baseline anti-abuse measure. Specific sensitive endpoints (login,
signup) apply their own stricter limit directly, on top of this.
"""
from slowapi import Limiter
from slowapi.util import get_remote_address

limiter = Limiter(key_func=get_remote_address, default_limits=["200/minute"])