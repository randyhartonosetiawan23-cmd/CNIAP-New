"""
Midtrans Payment Gateway - CNIAP Enterprise v2.3.0

Full integration with Midtrans payment gateway (Indonesia).
Supports:
- Snap (redirect)
- Core API (VA, E-wallet, QRIS, Credit Card)
- Callback verification
- Status checking
- Refunds

Reference: https://docs.midtrans.com/
"""


import base64
from datetime import UTC, datetime
from typing import Any, ClassVar

import httpx
from structlog import get_logger

from app.domains.billing.services.gateway.base import (
    CallbackResult,
    GatewayAuthError,
    GatewayConnectionError,
    GatewayError,
    GatewayValidationError,
    PaymentGateway,
    PaymentRequest,
    PaymentResult,
)

logger = get_logger("gateway.midtrans")


class MidtransGateway(PaymentGateway):
    """
    Midtrans Payment Gateway Integration.

    Provides both Snap (redirect) and Core API methods.
    """

    # Production URLs
    SNAP_PROD_URL: ClassVar[str] = "https://app.midtrans.com/snap/v1"
    CORE_PROD_URL: ClassVar[str] = "https://api.midtrans.com/v2"

    # Sandbox URLs
    SNAP_SANDBOX_URL: ClassVar[str] = "https://app.sandbox.midtrans.com/snap/v1"
    CORE_SANDBOX_URL: ClassVar[str] = "https://api.sandbox.midtrans.com/v2"

    # Status mappings
    STATUS_MAP: ClassVar[dict[str, str]] = {
        "capture": "paid",
        "settlement": "paid",
        "pending": "pending",
        "deny": "failed",
        "cancel": "cancelled",
        "expire": "expired",
        "failure": "failed",
        "refund": "refunded",
        "partial_refund": "refunded",
        "challenge": "challenge",
    }

    def __init__(
        self,
        server_key: str,
        client_key: str | None = None,
        is_production: bool = False,
        merchant_id: str | None = None,
    ) -> None:
        super().__init__(server_key, client_key, is_production)
        self.merchant_id = merchant_id

    @property
    def name(self) -> str:
        return "midtrans"

    @property
    def supports_cancel(self) -> bool:
        """Midtrans Core API supports cancel via POST /{order_id}/cancel."""
        return True

    @property
    def supports_refund(self) -> bool:
        """Midtrans Core API supports refund via POST /{order_id}/refund."""
        return True

    @property
    def base_url(self) -> str:
        return self.CORE_PROD_URL if self.is_production else self.CORE_SANDBOX_URL

    @property
    def snap_url(self) -> str:
        return self.SNAP_PROD_URL if self.is_production else self.SNAP_SANDBOX_URL

    def _get_auth_header(self) -> str:
        """Generate Basic Auth header from server key."""
        credentials = f"{self.server_key}:"
        encoded = base64.b64encode(credentials.encode()).decode()
        return f"Basic {encoded}"

    def _get_headers(self) -> dict[str, str]:
        """Get common request headers."""
        return {
            "Accept": "application/json",
            "Content-Type": "application/json",
            "Authorization": self._get_auth_header(),
        }

    async def _request(
        self,
        method: str,
        url: str,
        json_data: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """Make HTTP request to Midtrans API."""
        async with httpx.AsyncClient(timeout=30.0) as client:
            try:
                response = await client.request(
                    method=method,
                    url=url,
                    json=json_data,
                    headers=self._get_headers(),
                )

                data = response.json()

                if response.status_code == 401:
                    msg = "Invalid API credentials"
                    raise GatewayAuthError(
                        msg,
                        code="AUTH_ERROR",
                        response=data,
                    )

                if response.status_code >= 400:
                    status_message = data.get("status_message", "Unknown error")
                    status_code = data.get("status_code", str(response.status_code))
                    raise GatewayValidationError(
                        status_message,
                        code=status_code,
                        response=data,
                    )

                return data

            except httpx.TimeoutException as e:
                msg = "Connection timeout to Midtrans"
                raise GatewayConnectionError(
                    msg,
                    code="TIMEOUT",
                ) from e
            except httpx.RequestError as e:
                msg = f"Connection error: {e}"
                raise GatewayConnectionError(
                    msg,
                    code="CONNECTION_ERROR",
                ) from e

    def _build_payment_params(
        self,
        request: PaymentRequest,
    ) -> dict[str, Any]:
        """Build payment parameters based on payment type."""
        params: dict[str, Any] = {
            "transaction_details": {
                "order_id": request.order_id,
                "gross_amount": request.amount,
            },
        }

        # Add customer details
        if request.customer:
            params["customer_details"] = {
                "first_name": request.customer.name,
                "email": request.customer.email,
                "phone": request.customer.phone,
            }

        # Add item details
        if request.items:
            params["item_details"] = [
                {
                    "id": item.id,
                    "name": item.name[:50],  # Midtrans has 50 char limit
                    "price": item.price,
                    "quantity": item.quantity,
                }
                for item in request.items
            ]

        # Add expiry
        params["expiry"] = {
            "start_time": datetime.now(UTC).strftime("%Y-%m-%d %H:%M:%S %z"),
            "unit": "minutes",
            "duration": request.expiry_minutes,
        }

        # Payment type specific parameters
        if request.payment_method:
            payment_method = request.payment_method.lower()

            # Virtual Account
            if payment_method.endswith("_va") or payment_method in [
                "bca",
                "bni",
                "bri",
                "mandiri",
                "permata",
                "cimb",
            ]:
                bank = payment_method.replace("_va", "")
                if bank == "mandiri":
                    params["payment_type"] = "echannel"
                    params["echannel"] = {
                        "bill_info1": "Payment for",
                        "bill_info2": request.order_id,
                    }
                else:
                    params["payment_type"] = "bank_transfer"
                    params["bank_transfer"] = {"bank": bank}

            # E-Wallet
            elif payment_method in ["gopay", "shopeepay"]:
                params["payment_type"] = payment_method
                if request.callback_url:
                    params[payment_method] = {
                        "enable_callback": True,
                        "callback_url": request.callback_url,
                    }

            # QRIS
            elif payment_method == "qris":
                params["payment_type"] = "qris"
                params["qris"] = {"acquirer": "gopay"}

            # Convenience Store
            elif payment_method in ["indomaret", "alfamart"]:
                params["payment_type"] = "cstore"
                params["cstore"] = {"store": payment_method}

            # Credit Card
            elif payment_method in ["credit_card", "cc"]:
                params["payment_type"] = "credit_card"
                params["credit_card"] = {"secure": True}

        # Add metadata
        if request.metadata:
            params["custom_field1"] = str(request.metadata.get("custom1", ""))[:200]
            params["custom_field2"] = str(request.metadata.get("custom2", ""))[:200]
            params["custom_field3"] = str(request.metadata.get("custom3", ""))[:200]

        return params

    # ==========================================================================
    # SNAP API (Redirect Payment)
    # ==========================================================================

    async def create_snap_payment(self, request: PaymentRequest) -> PaymentResult:
        """
        Create payment via Snap (redirect to Midtrans payment page).

        Best for: Multiple payment options in one page.
        """
        params = self._build_payment_params(request)

        # Add enabled payments if specific method requested
        if request.payment_method:
            params["enabled_payments"] = [request.payment_method]

        # Add callbacks
        callbacks = {}
        if request.redirect_url:
            callbacks["finish"] = request.redirect_url
        if callbacks:
            params["callbacks"] = callbacks

        try:
            data = await self._request(
                "POST",
                f"{self.snap_url}/transactions",
                json_data=params,
            )

            return PaymentResult(
                success=True,
                order_id=request.order_id,
                external_id=data.get("token"),
                status="pending",
                redirect_url=data.get("redirect_url"),
                amount=request.amount,
                currency=request.currency,
                raw_response=data,
            )

        except GatewayError:
            raise
        except Exception as e:
            logger.exception(
                "midtrans.snap_error",
                order_id=request.order_id,
                error=str(e),
            )
            msg = f"Snap payment failed: {e}"
            raise GatewayError(msg) from e

    # ==========================================================================
    # CORE API (Direct Payment)
    # ==========================================================================

    async def create_payment(self, request: PaymentRequest) -> PaymentResult:
        """
        Create payment via Core API.

        Returns payment instructions (VA number, QR code, etc.)
        """
        params = self._build_payment_params(request)

        if not params.get("payment_type"):
            # Default to Snap if no payment type specified
            return await self.create_snap_payment(request)

        try:
            data = await self._request(
                "POST",
                f"{self.base_url}/charge",
                json_data=params,
            )

            result = PaymentResult(
                success=True,
                order_id=request.order_id,
                external_id=data.get("transaction_id"),
                status=self.STATUS_MAP.get(
                    data.get("transaction_status", "pending"),
                    "pending",
                ),
                payment_type=params.get("payment_type"),
                payment_method=request.payment_method,
                amount=request.amount,
                currency=request.currency,
                raw_response=data,
            )

            # Extract payment details based on type
            payment_type = params.get("payment_type")

            if payment_type == "bank_transfer":
                va_numbers = data.get("va_numbers", [])
                if va_numbers:
                    result.va_number = va_numbers[0].get("va_number")
                    result.payment_method = va_numbers[0].get("bank")
                # Permata specific
                if data.get("permata_va_number"):
                    result.va_number = data["permata_va_number"]

            elif payment_type == "echannel":
                result.va_number = data.get("bill_key")
                result.payment_code = data.get("biller_code")

            elif payment_type in ["gopay", "shopeepay"]:
                actions = data.get("actions", [])
                for action in actions:
                    if action.get("name") == "generate-qr-code":
                        result.qr_code_url = action.get("url")
                    elif action.get("name") == "deeplink-redirect":
                        result.deep_link_url = action.get("url")

            elif payment_type == "qris":
                actions = data.get("actions", [])
                for action in actions:
                    if action.get("name") == "generate-qr-code":
                        result.qr_code_url = action.get("url")

            elif payment_type == "cstore":
                result.payment_code = data.get("payment_code")

            # Parse timestamps
            if data.get("transaction_time"):
                result.created_at = datetime.strptime(
                    data["transaction_time"],
                    "%Y-%m-%d %H:%M:%S",
                ).replace(tzinfo=UTC)

            if data.get("expiry_time"):
                result.expires_at = datetime.strptime(
                    data["expiry_time"],
                    "%Y-%m-%d %H:%M:%S",
                ).replace(tzinfo=UTC)

            return result

        except GatewayError:
            raise
        except Exception as e:
            logger.exception(
                "midtrans.charge_error",
                order_id=request.order_id,
                error=str(e),
            )
            msg = f"Payment creation failed: {e}"
            raise GatewayError(msg) from e

    # ==========================================================================
    # CALLBACK VERIFICATION
    # ==========================================================================

    async def verify_callback(
        self,
        payload: dict[str, Any],
        signature: str | None = None,
        headers: dict[str, str] | None = None,
    ) -> CallbackResult:
        """
        Verify Midtrans notification callback.

        Midtrans uses SHA512 signature:
        SHA512(order_id + status_code + gross_amount + server_key)
        """
        order_id = payload.get("order_id")
        status_code = payload.get("status_code")
        gross_amount = payload.get("gross_amount")
        signature_key = payload.get("signature_key")

        if not all([order_id, status_code, gross_amount, signature_key]):
            return CallbackResult(
                valid=False,
                error_message="Missing required fields in callback",
                raw_data=payload,
            )

        # Verify signature
        sign_data = f"{order_id}{status_code}{gross_amount}{self.server_key}"
        expected_signature = self.generate_sha512(sign_data)

        if signature_key != expected_signature:
            logger.warning(
                "midtrans.invalid_signature",
                order_id=order_id,
                expected=expected_signature[:20],
                received=signature_key[:20],
            )
            return CallbackResult(
                valid=False,
                order_id=order_id,
                error_message="Invalid signature",
                raw_data=payload,
            )

        # Parse transaction status
        transaction_status = payload.get("transaction_status", "")
        fraud_status = payload.get("fraud_status", "")

        # Handle fraud status
        if fraud_status == "challenge":
            status = "challenge"
        elif fraud_status == "deny":
            status = "failed"
        else:
            status = self.STATUS_MAP.get(transaction_status, "pending")

        # Parse paid time
        paid_at = None
        if status == "paid":
            settlement_time = payload.get("settlement_time")
            if settlement_time:
                paid_at = datetime.strptime(
                    settlement_time,
                    "%Y-%m-%d %H:%M:%S",
                ).replace(tzinfo=UTC)

        return CallbackResult(
            valid=True,
            order_id=order_id,
            external_id=payload.get("transaction_id"),
            status=status,
            amount=int(float(gross_amount)),
            payment_type=payload.get("payment_type"),
            payment_method=payload.get("bank") or payload.get("payment_type"),
            paid_at=paid_at,
            raw_data=payload,
        )

    # ==========================================================================
    # STATUS CHECK
    # ==========================================================================

    async def check_status(self, order_id: str) -> PaymentResult:
        """Check payment status by order ID."""
        try:
            data = await self._request(
                "GET",
                f"{self.base_url}/{order_id}/status",
            )

            transaction_status = data.get("transaction_status", "pending")
            status = self.STATUS_MAP.get(transaction_status, "pending")

            return PaymentResult(
                success=True,
                order_id=order_id,
                external_id=data.get("transaction_id"),
                status=status,
                payment_type=data.get("payment_type"),
                amount=int(float(data.get("gross_amount", 0))),
                raw_response=data,
            )

        except GatewayError:
            raise
        except Exception as e:
            logger.exception("midtrans.status_error", order_id=order_id, error=str(e))
            msg = f"Status check failed: {e}"
            raise GatewayError(msg) from e

    # ==========================================================================
    # CANCELLATION & REFUND
    # ==========================================================================

    async def cancel_payment(self, order_id: str) -> PaymentResult:
        """Cancel a pending payment."""
        try:
            data = await self._request(
                "POST",
                f"{self.base_url}/{order_id}/cancel",
            )

            return PaymentResult(
                success=True,
                order_id=order_id,
                external_id=data.get("transaction_id"),
                status="cancelled",
                raw_response=data,
            )

        except GatewayError:
            raise
        except Exception as e:
            logger.exception("midtrans.cancel_error", order_id=order_id, error=str(e))
            msg = f"Cancellation failed: {e}"
            raise GatewayError(msg) from e

    async def refund_payment(
        self,
        order_id: str,
        amount: int | None = None,
        reason: str | None = None,
    ) -> PaymentResult:
        """
        Refund a settled payment.

        Note: Only works for credit card and certain e-wallet payments.
        """
        params = {}
        if amount:
            params["refund_amount"] = amount
        if reason:
            params["reason"] = reason

        try:
            data = await self._request(
                "POST",
                f"{self.base_url}/{order_id}/refund",
                json_data=params if params else None,
            )

            return PaymentResult(
                success=True,
                order_id=order_id,
                external_id=data.get("transaction_id"),
                status="refunded",
                amount=amount or int(float(data.get("gross_amount", 0))),
                raw_response=data,
            )

        except GatewayError:
            raise
        except Exception as e:
            logger.exception("midtrans.refund_error", order_id=order_id, error=str(e))
            msg = f"Refund failed: {e}"
            raise GatewayError(msg) from e
