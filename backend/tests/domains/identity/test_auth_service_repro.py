from unittest.mock import AsyncMock, MagicMock, patch
import pytest
from app.domains.identity.services.auth_service import IPBlockedError, auth_service
from app.domains.observability.models.audit_model import IPAccessControl

@pytest.mark.asyncio
async def test_cache_bypass_bug():
    """
    Reproduction of Cache Bypass Bug:
    1. Check access for Role A (Allowed). Cache gets set (Key should include role).
    2. Check access for Role B (Should be Blocked). Cache miss (correct) -> DB check -> Blocked.
    """
    mock_session = AsyncMock()
    ip_address = "1.2.3.4"
    
    # Mock Cache
    mock_cache_store = {}
    
    async def mock_get(key):
        return mock_cache_store.get(key)
        
    async def mock_set(key, value, ttl=None):
        mock_cache_store[key] = value

    with patch("app.domains.identity.services.auth_service.cache.get", side_effect=mock_get), \
         patch("app.domains.identity.services.auth_service.cache.set", side_effect=mock_set):
        
        # --- Mock Data ---
        mock_rule_admin = MagicMock(spec=IPAccessControl)
        mock_rule_admin.rule_type = "whitelist"
        mock_rule_admin.ip_address = "1.2.3.4" 
        mock_rule_admin.applies_to_role = "admin"
        mock_rule_admin.is_active = True
        
        mock_rule_guest = MagicMock(spec=IPAccessControl)
        mock_rule_guest.rule_type = "whitelist"
        mock_rule_guest.ip_address = "5.6.7.8" # Different IP
        mock_rule_guest.applies_to_role = "guest"
        mock_rule_guest.is_active = True

        # --- Mock Results ---
        # 1. Empty Result (for Blacklist queries)
        mock_res_empty = MagicMock()
        mock_res_empty.scalars.return_value.all.return_value = []

        # 2. Admin Whitelist Result
        mock_res_admin = MagicMock()
        mock_res_admin.scalars.return_value.all.return_value = [mock_rule_admin]

        # 3. Guest Whitelist Result
        mock_res_guest = MagicMock()
        mock_res_guest.scalars.return_value.all.return_value = [mock_rule_guest]

        # Sequence of execute calls:
        # Step 1 (Admin):
        #   - Query 1: Blacklist -> Empty
        #   - Query 2: Whitelist -> Admin Result
        # Step 2 (Guest):
        #   - Query 1: Blacklist -> Empty
        #   - Query 2: Whitelist -> Guest Result
        
        results_sequence = iter([
            mock_res_empty, mock_res_admin, 
            mock_res_empty, mock_res_guest
        ])

        async def execute_side_effect(*args, **kwargs):
            return next(results_sequence)
            
        mock_session.execute.side_effect = execute_side_effect
        
        # --- Step 1: Admin access (Allowed) ---
        await auth_service.check_ip_access(mock_session, ip_address, user_role="admin")
        
        # Verify cache allows admin specific key
        # Depending on fix, key is f"ip_allowed:{ip}:{role}"
        # We assert that SOMETHING is cached, but more importantly Step 2 works.
        
        # --- Step 2: Guest access (Should be Blocked) ---
        with pytest.raises(IPBlockedError, match="Access denied"):
             await auth_service.check_ip_access(mock_session, ip_address, user_role="guest")
