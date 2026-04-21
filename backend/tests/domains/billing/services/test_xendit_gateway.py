import pytest
import respx
from app.domains.billing.services.gateway.base import CustomerDetails, PaymentRequest
from app.domains.billing.services.gateway.xendit import XenditGateway
from httpx import Response


@pytest.fixture
def xendit_gateway():
    return XenditGateway(
        server_key="test_key",
        is_production=False,
        webhook_token="test_webhook",
    )


def test_name(xendit_gateway):
    assert xendit_gateway.name == "xendit"


def test_supports_cancel_true(xendit_gateway):
    """XenditGateway implements cancel_payment (VA expire + e-wallet void) → flag must be True."""
    assert xendit_gateway.supports_cancel is True


def test_supports_refund_true(xendit_gateway):
    """XenditGateway implements refund_payment via /refunds API → flag must be True."""
    assert xendit_gateway.supports_refund is True


@pytest.fixture
def payment_request():
    return PaymentRequest(
        order_id="ORD-001",
        amount=100000,
        currency="IDR",
        expiry_minutes=60,
        customer=CustomerDetails(
            name="John Doe",
            email="john@example.com",
            phone="08123456789",
        ),
    )


@respx.mock
@pytest.mark.asyncio
async def test_create_va_payment(xendit_gateway, payment_request):
    respx.post("https://api.xendit.co/callback_virtual_accounts").mock(
        return_value=Response(
            200,
            json={
                "id": "VA-123",
                "account_number": "123456",
                "status": "PENDING",
            },
        ),
    )

    result = await xendit_gateway.create_va_payment(payment_request, "bca")
    assert result.success
    assert result.payment_type == "virtual_account"
    assert result.va_number == "123456"


@respx.mock
@pytest.mark.asyncio
async def test_create_ewallet_payment(xendit_gateway, payment_request):
    respx.post("https://api.xendit.co/ewallets/charges").mock(
        return_value=Response(
            200,
            json={
                "id": "EW-123",
                "status": "PENDING",
                "actions": {
                    "mobile_web_checkout_url": "https://redirect.com",
                },
            },
        ),
    )

    result = await xendit_gateway.create_ewallet_payment(payment_request, "ovo")
    assert result.success
    assert result.payment_type == "ewallet"
    assert result.redirect_url == "https://redirect.com"


@respx.mock
@pytest.mark.asyncio
async def test_create_qris_payment(xendit_gateway, payment_request):
    respx.post("https://api.xendit.co/qr_codes").mock(
        return_value=Response(
            200,
            json={
                "id": "QR-123",
                "qr_string": "000201...",
            },
        ),
    )

    result = await xendit_gateway.create_qris_payment(payment_request)
    assert result.success
    assert result.payment_type == "qris"
    assert result.qr_code_url == "000201..."


@respx.mock
@pytest.mark.asyncio
async def test_create_retail_payment(xendit_gateway, payment_request):
    respx.post("https://api.xendit.co/fixed_payment_code").mock(
        return_value=Response(
            200,
            json={
                "id": "RT-123",
                "payment_code": "Code123",
            },
        ),
    )

    result = await xendit_gateway.create_retail_payment(payment_request, "alfamart")
    assert result.success
    assert result.payment_type == "retail"
    assert result.payment_code == "Code123"


@respx.mock
@pytest.mark.asyncio
async def test_create_payment_unified(xendit_gateway, payment_request):
    # Mock for VA
    respx.post("https://api.xendit.co/callback_virtual_accounts").mock(
        return_value=Response(
            200,
            json={"id": "VA-001", "account_number": "111", "status": "PENDING"},
        ),
    )

    payment_request.payment_method = "bca_va"
    result = await xendit_gateway.create_payment(payment_request)
    assert result.payment_type == "virtual_account"


@pytest.mark.asyncio
async def test_verify_callback(xendit_gateway):
    payload = {
        "external_id": "ORD-001",
        "callback_virtual_account_id": "VA-123",
        "amount": 100000,
        "transaction_timestamp": "2024-01-01T12:00:00.000Z",
    }
    headers = {"x-callback-token": "test_webhook"}

    result = await xendit_gateway.verify_callback(payload, headers=headers)
    assert result.valid
    assert result.status == "paid"


@respx.mock
@pytest.mark.asyncio
async def test_check_status_found(xendit_gateway):
    # Mock VA lookup found
    respx.get(
        "https://api.xendit.co/callback_virtual_accounts?external_id=ORD-001",
    ).mock(
        return_value=Response(
            200,
            json=[
                {
                    "id": "VA-123",
                    "status": "ACTIVE",
                    "account_number": "123456",
                },
            ],
        ),
    )

    result = await xendit_gateway.check_status("ORD-001")
    assert result.success
    assert result.status == "pending"


@respx.mock
@pytest.mark.asyncio
async def test_check_status_not_found(xendit_gateway):
    # Mock VA lookup not found (HTTP 200 empty list or 404?)
    # Gateway implementation expects empty list or 404 handled?
    respx.get(
        "https://api.xendit.co/callback_virtual_accounts?external_id=ORD-001",
    ).mock(
        return_value=Response(200, json=[]),
    )
    # Mock Ewallet lookup not found
    respx.get("https://api.xendit.co/ewallets/charges?reference_id=ORD-001").mock(
        return_value=Response(200, json=[]),
    )

    result = await xendit_gateway.check_status("ORD-001")
    assert result.status == "pending"
    assert result.error_message == "Payment not found in any channel"
