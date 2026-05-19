# [2026-05-19] randyhartonosetiawan23@mhs.politala.ac.id
# CHANGE  : Removed sso from public routes __init__ exports
# REASON  : User requested purging unused/redundant social login features from captive portal
# IMPACT  : public API package structure
# REF     : none

# Public API endpoints (no authentication required)
# Used for: Captive Portal

from app.api.public import portal

__all__ = ["portal"]
