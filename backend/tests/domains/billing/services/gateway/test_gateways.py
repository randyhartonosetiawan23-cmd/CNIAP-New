"""
Tests for Billing Gateways (Midtrans) using RESPK.
"""

import hashlib

import pytest
import respx
from app.domains.billing.services.gateway.base import (
    CustomerDetails,
    GatewayAuthError,
    GatewayValidationError,
    ItemDetails,
    PaymentRequest,
)
from app.domains.billing.services.gateway.midtrans import MidtransGateway
from httpx import Response


@pytest.fixture
def midtrans_gateway():
    return MidtransGateway(
        server_key="SB-Mid-server-test",
        client_key="SB-Mid-client-test",
        is_production=False,
        merchant_id="G12345",
    )


@pytest.fixture
def payment_request():
    return PaymentRequest(
        order_id="ORDER-101",
        amount=100000,
        currency="IDR",
        customer=CustomerDetails(
            name="Test User",
            email="test@example.com",
            phone="08123456789",
        ),
        items=[
            ItemDetails(
                id="ITEM-1",
                name="Test Item",
                price=100000,
                quantity=1,
            ),
        ],
        redirect_url="http://localhost/finish",
    )


@pytest.mark.asyncio
class TestMidtransGateway:
    # ---- capability flags ----
    def test_name(self, midtrans_gateway):
        assert midtrans_gateway.name == "midtrans"

    def test_supports_cancel_true(self, midtrans_gateway):
        """MidtransGateway implements cancel_payment → flag must be True."""
        assert midtrans_gateway.supports_cancel is True

    def test_supports_refund_true(self, midtrans_gateway):
        """MidtransGateway implements refund_payment → flag must be True."""
        assert midtrans_gateway.supports_refund is True

    async def test_initialization(self, midtrans_gateway):
        assert midtrans_gateway.server_key == "SB-Mid-server-test"
        assert midtrans_gateway.base_url == MidtransGateway.CORE_SANDBOX_URL
        assert midtrans_gateway.snap_url == MidtransGateway.SNAP_SANDBOX_URL

    async def test_get_headers(self, midtrans_gateway):
        headers = midtrans_gateway._get_headers()
        assert "Authorization" in headers
        assert "Basic " in headers["Authorization"]
        assert headers["Content-Type"] == "application/json"

    @respx.mock
    async def test_create_snap_payment_success(self, midtrans_gateway, payment_request):
        # Mock API response
        mock_response = {
            "token": "SNAP_TOKEN_123",
            "redirect_url": "https://app.sandbox.midtrans.com/snap/v2/vtweb/123",
        }

        # Mock the specific Snap URL
        respx.post(f"{midtrans_gateway.snap_url}/transactions").mock(
            return_value=Response(201, json=mock_response),
        )

        result = await midtrans_gateway.create_snap_payment(payment_request)

        assert result.success is True
        assert result.external_id == "SNAP_TOKEN_123"
        assert (
            result.redirect_url == "https://app.sandbox.midtrans.com/snap/v2/vtweb/123"
        )
        assert result.status == "pending"

    @respx.mock
    async def test_create_payment_core_api_permata(
        self,
        midtrans_gateway,
        payment_request,
    ):
        # Test Core API for Permata VA
        payment_request.payment_type = "bank_transfer"
        payment_request.payment_method = "permata"

        mock_response = {
            "status_code": "201",
            "status_message": "Success, Permata VA transaction is successful",
            "transaction_id": "aa3a-4422",
            "order_id": payment_request.order_id,
            "gross_amount": "100000.00",
            "currency": "IDR",
            "payment_type": "bank_transfer",
            "transaction_time": "2023-10-01 10:00:00",
            "transaction_status": "pending",
            "fraud_status": "accept",
            "permata_va_number": "8778000000000001",
        }

        respx.post(f"{midtrans_gateway.base_url}/charge").mock(
            return_value=Response(201, json=mock_response),
        )

        result = await midtrans_gateway.create_payment(payment_request)

        assert result.success is True
        assert result.va_number == "8778000000000001"
        assert result.payment_type == "bank_transfer"

    @respx.mock
    async def test_create_payment_auth_error(self, midtrans_gateway, payment_request):
        payment_request.payment_method = "permata"
        respx.post(f"{midtrans_gateway.base_url}/charge").mock(
            return_value=Response(401, json={"status_message": "Unauthorized"}),
        )

        with pytest.raises(GatewayAuthError):
            await midtrans_gateway.create_payment(payment_request)

    @respx.mock
    async def test_create_payment_validation_error(
        self,
        midtrans_gateway,
        payment_request,
    ):
        payment_request.payment_method = "permata"
        respx.post(f"{midtrans_gateway.base_url}/charge").mock(
            return_value=Response(
                400,
                json={
                    "status_code": "400",
                    "status_message": "Validation Error",
                },
            ),
        )

        with pytest.raises(GatewayValidationError):
            await midtrans_gateway.create_payment(payment_request)

    async def test_verify_callback_valid_signature(self, midtrans_gateway):
        order_id = "ORDER-101"
        status_code = "200"
        gross_amount = "100000.00"
        server_key = midtrans_gateway.server_key

        # Calculate signature
        sign_str = f"{order_id}{status_code}{gross_amount}{server_key}"
        signature = hashlib.sha512(sign_str.encode()).hexdigest()

        payload = {
            "order_id": order_id,
            "status_code": status_code,
            "gross_amount": gross_amount,
            "signature_key": signature,
            "transaction_status": "settlement",
            "transaction_id": "TX-123",
            "payment_type": "credit_card",
            "fraud_status": "accept",
            "settlement_time": "2023-10-01 12:00:00",
        }

        result = await midtrans_gateway.verify_callback(payload)

        assert result.valid is True
        assert result.order_id == order_id
        assert result.status == "paid"
        assert result.amount == 100000

    async def test_verify_callback_invalid_signature(self, midtrans_gateway):
        payload = {
            "order_id": "ORDER-101",
            "status_code": "200",
            "gross_amount": "100000.00",
            "signature_key": "invalid_signature",
        }

        result = await midtrans_gateway.verify_callback(payload)

        assert result.valid is False
        assert result.error_message == "Invalid signature"

    @respx.mock
    async def test_check_status(self, midtrans_gateway):
        order_id = "ORDER-101"
        mock_response = {
            "transaction_status": "settlement",
            "transaction_id": "TX-123",
            "order_id": order_id,
            "gross_amount": "100000.00",
            "payment_type": "credit_card",
        }

        respx.get(f"{midtrans_gateway.base_url}/{order_id}/status").mock(
            return_value=Response(200, json=mock_response),
        )

        result = await midtrans_gateway.check_status(order_id)

        assert result.success is True
        assert result.status == "paid"

    @respx.mock
    async def test_cancel_payment(self, midtrans_gateway):
        order_id = "ORDER-101"
        mock_response = {
            "transaction_status": "cancel",
            "status_code": "200",
            "status_message": "Success, transaction is canceled",
            "transaction_id": "TX-123",
        }

        respx.post(f"{midtrans_gateway.base_url}/{order_id}/cancel").mock(
            return_value=Response(200, json=mock_response),
        )

        result = await midtrans_gateway.cancel_payment(order_id)

        assert result.status == "cancelled"

    @respx.mock
    async def test_refund_payment(self, midtrans_gateway):
        order_id = "ORDER-101"
        mock_response = {
            "transaction_status": "refund",
            "status_code": "200",
            "transaction_id": "TX-123",
            "gross_amount": "100000.00",
        }

        respx.post(f"{midtrans_gateway.base_url}/{order_id}/refund").mock(
            return_value=Response(200, json=mock_response),
        )

        result = await midtrans_gateway.refund_payment(
            order_id,
            amount=100000,
            reason="Defective",
        )

        assert result.status == "refunded"
