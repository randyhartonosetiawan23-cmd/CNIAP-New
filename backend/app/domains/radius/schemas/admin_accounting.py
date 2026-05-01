# [2026-04-30] AI-ASSISTANT
# CHANGE  : New AdminAccountingSchema for management plane telemetry
# REASON  : Enforce strict input validation (Secure SDLC) for RADIUS accounting data
# IMPACT  : Radius domain, API validation layer
# REF     : CNIAP-SEC-AAA-2026

from typing import Optional
from pydantic import BaseModel, Field

class AdminAccountingRequest(BaseModel):
    """Schema for validated RADIUS accounting data from FreeRADIUS rest module."""
    
    username: str = Field(..., min_length=1, max_length=128)
    acct_session_id: str = Field(..., min_length=1, max_length=128)
    acct_unique_id: str = Field(..., min_length=1, max_length=128)
    
    nas_ip: str = Field(..., min_length=7, max_length=45)
    nas_name: Optional[str] = Field(None, max_length=255)
    nas_port_id: Optional[str] = Field(None, max_length=128)
    nas_port_type: Optional[str] = Field(None, max_length=64)
    
    acct_status_type: str = Field(..., description="Start, Stop, Interim-Update")
    
    acct_session_time: Optional[int] = Field(None, ge=0)
    acct_input_octets: Optional[int] = Field(None, ge=0)
    acct_output_octets: Optional[int] = Field(None, ge=0)
    
    calling_station_id: Optional[str] = Field(None, max_length=128)
    called_station_id: Optional[str] = Field(None, max_length=128)
    
    acct_terminate_cause: Optional[str] = Field(None, max_length=64)
