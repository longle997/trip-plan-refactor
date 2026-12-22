"""ASGI entry point for the Vercel backend service; local runs use tripplan.main:create_app."""
from os import environ

from tripplan.main import create_app

if not environ.get("TRIPPLAN_FRONTEND_ORIGIN"):
    raise RuntimeError("Set TRIPPLAN_FRONTEND_ORIGIN to the public https URL of this deployment.")

app = create_app()
