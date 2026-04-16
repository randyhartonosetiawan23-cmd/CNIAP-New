"""
Xendit Payment Gateway - CNIAP Enterprise v2.3.0

Full integration with Xendit payment gateway (Indonesia/SEA).
Supports:
- Virtual Account (Indonesian banks)
- E-Wallets (OVO, Dana, LinkAja, ShopeePay)
- QRIS
- Retail Outlets
- Direct Debit
- Callback verification

Reference: https://developers.xendit.co/
"""


import base64
from datetime import UTC, datetime, timedelta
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

logger = get_logger("gateway.xendit")


class XenditGateway(PaymentGateway):
    """
    Xendit Payment Gateway Integration.

    Provides VA, E-Wallet, QRIS, and Retail payment methods.
    """

    # API URLs
    PROD_URL: ClassVar[str] = "https://api.xendit.co"
    # Xendit doesn't have a separate sandbox URL, uses test mode keys instead

    # Bank codes for VA
    BANK_CODES: ClassVar[dict[str, str]] = {
        "bca": "BCA",
        "bni": "BNI",
        "bri": "BRI",
        "mandiri": "MANDIRI",
        "permata": "PERMATA",
        "bsi": "BSI",
        "bjb": "BJB",
        "cimb": "CIMB",
        "sahabat_sampoerna": "SAHABAT_SAMPOERNA",
    }

    # E-Wallet channel codes
    EWALLET_CHANNELS: ClassVar[dict[str, str]] = {
        "ovo": "OVO",
        "dana": "DANA",
        "linkaja": "LINKAJA",
        "shopeepay": "SHOPEEPAY",
        "astrapay": "ASTRAPAY",
        "jeniuspay": "JENIUSPAY",
    }

    # Retail outlet codes
    RETAIL_CHANNELS: ClassVar[dict[str, str]] = {
        "alfamart": "ALFAMART",
        "indomaret": "INDOMARET",
    }

    # Status mapping
    STATUS_MAP: ClassVar[dict[str, str]] = {
        "PENDING": "pending",
        "ACTIVE": "pending",
        "PAID": "paid",
        "SETTLED": "paid",
        "COMPLETED": "paid",
        "SUCCEEDED": "paid",
        "EXPIRED": "expired",
        "FAILED": "failed",
        "VOIDED": "cancelled",
        "REFUNDED": "refunded",
    }

    def __init__(
        self,
        server_key: str,
        client_key: str | None = None,
        is_production: bool = False,
        webhook_token: str | None = None,
    ) -> None:
        """
        Initialize Xendit gateway.

        Args:
            server_key: Xendit API key (Secret Key)
            client_key: Not used for Xendit
            is_production: Production mode flag
            webhook_token: Webhook verification token
        """
        super().__init__(server_key, client_key, is_production)
        self.webhook_token = webhook_token

    @property
    def name(self) -> str:
        return "xendit"

    @property
    def supports_cancel(self) -> bool:
        """Xendit supports VA expiry and e-wallet void as cancellation."""
        return True

    @property
    def supports_refund(self) -> bool:
        """Xendit supports refunds via the /refunds API."""
        return True

    @property
    def base_url(self) -> str:
        return self.PROD_URL

    def _get_auth_header(self) -> str:
        """Generate Basic Auth header from API key."""
        credentials = f"{self.server_key}:"
        encoded = base64.b64encode(credentials.encode()).decode()
        return f"Basic {encoded}"

    def _get_headers(self) -> dict[str, str]:
        """Get common request headers."""
        return {
            "Authorization": self._get_auth_header(),
            "Content-Type": "application/json",
        }

    async def _request(
        self,
        method: str,
        endpoint: str,
        json_data: dict[str, Any] | None = None,
        idempotency_key: str | None = None,
    ) -> dict[str, Any]:
        """Make HTTP request to Xendit API."""
        headers = self._get_headers()
        if idempotency_key:
            headers["X-IDEMPOTENCY-KEY"] = idempotency_key

        url = f"{self.base_url}{endpoint}"

        async with httpx.AsyncClient(timeout=30.0) as client:
            try:
                response = await client.request(
                    method=method,
                    url=url,
                    json=json_data,
                    headers=headers,
                )

                # Handle empty response
                if response.status_code == 204:
                    return {}

                data = response.json()

                if response.status_code == 401:
                    msg = "Invalid API credentials"
                    raise GatewayAuthError(
                        msg,
                        code="AUTH_ERROR",
                        response=data,
                    )

                if response.status_code >= 400:
                    error_code = data.get("error_code", "UNKNOWN_ERROR")
                    message = data.get("message", "Unknown error")
                    raise GatewayValidationError(
                        message,
                        code=error_code,
                        response=data,
                    )

                return data

            except httpx.TimeoutException as e:
                msg = "Connection timeout to Xendit"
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

    # ==========================================================================
    # VIRTUAL ACCOUNT
    # ==========================================================================

    async def create_va_payment(
        self,
        request: PaymentRequest,
        bank_code: str,
    ) -> PaymentResult:
        """Create Virtual Account payment."""
        bank = self.BANK_CODES.get(bank_code.lower(), bank_code.upper())

        expiry_date = datetime.now(UTC) + timedelta(minutes=request.expiry_minutes)

        params = {
            "external_id": request.order_id,
            "bank_code": bank,
            "name": request.customer.name if request.customer else "Customer",
            "expected_amount": request.amount,
            "is_closed": True,  # Exact amount only
            "is_single_use": True,  # One-time use
            "expiration_date": expiry_date.isoformat(),
        }

        if request.customer and request.customer.email:
            params["email"] = request.customer.email
        if request.customer and request.customer.phone:
            params["phone"] = request.customer.phone

        try:
            data = await self._request(
                "POST",
                "/callback_virtual_accounts",
                json_data=params,
                idempotency_key=request.order_id,
            )

            return PaymentResult(
                success=True,
                order_id=request.order_id,
                external_id=data.get("id"),
                status="pending",
                payment_type="virtual_account",
                payment_method=bank_code,
                va_number=data.get("account_number"),
                amount=request.amount,
                currency=request.currency,
                expires_at=expiry_date,
                raw_response=data,
            )

        except GatewayError:
            raise
        except Exception as e:
            logger.exception("xendit.va_error", order_id=request.order_id, error=str(e))
            msg = f"VA creation failed: {e}"
            raise GatewayError(msg) from e

    # ==========================================================================
    # E-WALLET
    # ==========================================================================

    async def create_ewallet_payment(
        self,
        request: PaymentRequest,
        channel_code: str,
    ) -> PaymentResult:
        """Create E-Wallet payment (OVO, Dana, etc.)."""
        channel = self.EWALLET_CHANNELS.get(channel_code.lower(), channel_code.upper())

        params = {
            "reference_id": request.order_id,
            "currency": request.currency,
            "amount": request.amount,
            "checkout_method": "ONE_TIME_PAYMENT",
            "channel_code": f"ID_{channel}",
            "channel_properties": {},
        }

        # Add success redirect URL
        if request.redirect_url:
            params["channel_properties"]["success_redirect_url"] = request.redirect_url

        # OVO requires mobile number
        if channel == "OVO" and request.customer and request.customer.phone:
            phone = request.customer.phone
            # Normalize to +62
            if phone.startswith("0"):
                phone = "+62" + phone[1:]
            elif not phone.startswith("+"):
                phone = "+" + phone
            params["channel_properties"]["mobile_number"] = phone

        try:
            data = await self._request(
                "POST",
                "/ewallets/charges",
                json_data=params,
                idempotency_key=request.order_id,
            )

            result = PaymentResult(
                success=True,
                order_id=request.order_id,
                external_id=data.get("id"),
                status=self.STATUS_MAP.get(data.get("status", "PENDING"), "pending"),
                payment_type="ewallet",
                payment_method=channel_code,
                amount=request.amount,
                currency=request.currency,
                raw_response=data,
            )

            # Extract action URLs
            actions = data.get("actions", {})
            if actions.get("desktop_web_checkout_url"):
                result.redirect_url = actions["desktop_web_checkout_url"]
            elif actions.get("mobile_web_checkout_url"):
                result.redirect_url = actions["mobile_web_checkout_url"]
            if actions.get("mobile_deeplink_checkout_url"):
                result.deep_link_url = actions["mobile_deeplink_checkout_url"]
            if actions.get("qr_checkout_string"):
                result.qr_code_url = actions["qr_checkout_string"]

            return result

        except GatewayError:
            raise
        except Exception as e:
            logger.exception(
                "xendit.ewallet_error",
                order_id=request.order_id,
                error=str(e),
            )
            msg = f"E-Wallet payment failed: {e}"
            raise GatewayError(msg) from e

    # ==========================================================================
    # QRIS
    # ==========================================================================

    async def create_qris_payment(self, request: PaymentRequest) -> PaymentResult:
        """Create QRIS payment."""
        expiry_date = datetime.now(UTC) + timedelta(minutes=request.expiry_minutes)

        params = {
            "reference_id": request.order_id,
            "type": "DYNAMIC",
            "currency": request.currency,
            "amount": request.amount,
            "expires_at": expiry_date.isoformat(),
        }

        try:
            data = await self._request(
                "POST",
                "/qr_codes",
                json_data=params,
                idempotency_key=request.order_id,
            )

            return PaymentResult(
                success=True,
                order_id=request.order_id,
                external_id=data.get("id"),
                status="pending",
                payment_type="qris",
                payment_method="qris",
                qr_code_url=data.get("qr_string"),
                amount=request.amount,
                currency=request.currency,
                expires_at=expiry_date,
                raw_response=data,
            )

        except GatewayError:
            raise
        except Exception as e:
            logger.exception(
                "xendit.qris_error",
                order_id=request.order_id,
                error=str(e),
            )
            msg = f"QRIS creation failed: {e}"
            raise GatewayError(msg) from e

    # ==========================================================================
    # RETAIL OUTLET
    # ==========================================================================

    async def create_retail_payment(
        self,
        request: PaymentRequest,
        retail_code: str,
    ) -> PaymentResult:
        """Create retail outlet payment (Alfamart/Indomaret)."""
        outlet = self.RETAIL_CHANNELS.get(retail_code.lower(), retail_code.upper())

        expiry_date = datetime.now(UTC) + timedelta(minutes=request.expiry_minutes)

        params = {
            "external_id": request.order_id,
            "retail_outlet_name": outlet,
            "name": request.customer.name if request.customer else "Customer",
            "expected_amount": request.amount,
            "expiration_date": expiry_date.isoformat(),
            "is_single_use": True,
        }

        try:
            data = await self._request(
                "POST",
                "/fixed_payment_code",
                json_data=params,
                idempotency_key=request.order_id,
            )

            return PaymentResult(
                success=True,
                order_id=request.order_id,
                external_id=data.get("id"),
                status="pending",
                payment_type="retail",
                payment_method=retail_code,
                payment_code=data.get("payment_code"),
                amount=request.amount,
                currency=request.currency,
                expires_at=expiry_date,
                raw_response=data,
            )

        except GatewayError:
            raise
        except Exception as e:
            logger.exception(
                "xendit.retail_error",
                order_id=request.order_id,
                error=str(e),
            )
            msg = f"Retail payment failed: {e}"
            raise GatewayError(msg) from e

    # ==========================================================================
    # UNIFIED CREATE PAYMENT
    # ==========================================================================

    async def create_payment(self, request: PaymentRequest) -> PaymentResult:
        """
        Create payment based on payment method.

        Routes to appropriate method based on payment_method field.
        """
        method = (request.payment_method or "").lower()

        # Virtual Account
        if method in self.BANK_CODES or method.endswith("_va"):
            bank = method.replace("_va", "")
            return await self.create_va_payment(request, bank)

        # E-Wallet
        if method in self.EWALLET_CHANNELS:
            return await self.create_ewallet_payment(request, method)

        # QRIS
        if method == "qris":
            return await self.create_qris_payment(request)

        # Retail
        if method in self.RETAIL_CHANNELS:
            return await self.create_retail_payment(request, method)

        # Default to QRIS if no method specified
        if not method:
            return await self.create_qris_payment(request)

        msg = f"Unsupported payment method: {method}"
        raise GatewayValidationError(
            msg,
            code="INVALID_PAYMENT_METHOD",
        )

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
        Verify Xendit webhook callback.

        Xendit uses x-callback-token header for verification.
        """
        headers = headers or {}

        # Get callback token from header
        callback_token = headers.get("x-callback-token") or headers.get(
            "X-CALLBACK-TOKEN",
        )

        # Verify token if webhook_token is configured
        if self.webhook_token and callback_token != self.webhook_token:
            logger.warning(
                "xendit.invalid_callback_token",
                received=callback_token[:10] if callback_token else "None",
            )
            return CallbackResult(
                valid=False,
                error_message="Invalid callback token",
                raw_data=payload,
            )

        # Determine callback type and extract data
        external_id = payload.get("external_id") or payload.get("reference_id")
        payment_id = payload.get("id")

        # VA callback
        if "callback_virtual_account_id" in payload or payload.get("bank_code"):
            status = "paid" if payload.get("transaction_timestamp") else "pending"
            return CallbackResult(
                valid=True,
                order_id=external_id,
                external_id=payload.get("callback_virtual_account_id") or payment_id,
                status=status,
                amount=payload.get("amount"),
                payment_type="virtual_account",
                payment_method=payload.get("bank_code", "").lower(),
                paid_at=self._parse_timestamp(payload.get("transaction_timestamp")),
                raw_data=payload,
            )

        # E-Wallet callback
        if (
            payload.get("channel_code")
            or "ewallet" in str(payload.get("type", "")).lower()
        ):
            status = self.STATUS_MAP.get(payload.get("status", ""), "pending")
            channel = payload.get("channel_code", "").replace("ID_", "").lower()
            return CallbackResult(
                valid=True,
                order_id=external_id,
                external_id=payment_id,
                status=status,
                amount=payload.get("capture_amount") or payload.get("charge_amount"),
                payment_type="ewallet",
                payment_method=channel,
                paid_at=self._parse_timestamp(payload.get("updated")),
                raw_data=payload,
            )

        # QRIS callback
        if payload.get("qr_id") or payload.get("qr_code"):
            status = self.STATUS_MAP.get(payload.get("status", ""), "pending")
            return CallbackResult(
                valid=True,
                order_id=external_id,
                external_id=payload.get("qr_id") or payment_id,
                status=status,
                amount=payload.get("amount"),
                payment_type="qris",
                payment_method="qris",
                paid_at=self._parse_timestamp(payload.get("created")),
                raw_data=payload,
            )

        # Retail callback
        if payload.get("retail_outlet_name") or payload.get("payment_code"):
            return CallbackResult(
                valid=True,
                order_id=external_id,
                external_id=payment_id,
                status="paid",
                amount=payload.get("amount"),
                payment_type="retail",
                payment_method=payload.get("retail_outlet_name", "").lower(),
                paid_at=self._parse_timestamp(payload.get("transaction_timestamp")),
                raw_data=payload,
            )

        # Generic callback
        return CallbackResult(
            valid=True,
            order_id=external_id,
            external_id=payment_id,
            status=self.STATUS_MAP.get(payload.get("status", ""), "pending"),
            raw_data=payload,
        )

    def _parse_timestamp(self, timestamp: str | None) -> datetime | None:
        """Parse Xendit timestamp to datetime."""
        if not timestamp:
            return None
        try:
            # Try ISO format
            return datetime.fromisoformat(timestamp)
        except ValueError:
            try:
                # Try alternative format
                return datetime.strptime(timestamp, "%Y-%m-%dT%H:%M:%S.%fZ").replace(
                    tzinfo=UTC,
                )
            except ValueError:
                return None

    # ==========================================================================
    # STATUS CHECK
    # ==========================================================================

    async def check_status(self, order_id: str) -> PaymentResult:
        """
        Check payment status.

        Note: Xendit requires knowing the payment type to check status.
        This method tries multiple endpoints.
        """
        # Try VA status
        try:
            data = await self._request(
                "GET",
                f"/callback_virtual_accounts?external_id={order_id}",
            )
            if data:
                va = data[0] if isinstance(data, list) else data
                return PaymentResult(
                    success=True,
                    order_id=order_id,
                    external_id=va.get("id"),
                    status="pending" if va.get("status") == "ACTIVE" else "paid",
                    payment_type="virtual_account",
                    va_number=va.get("account_number"),
                    raw_response=va,
                )
        except GatewayError:
            logger.debug("xendit.status.va_not_found", order_id=order_id)

        # Try E-Wallet status
        try:
            data = await self._request(
                "GET",
                f"/ewallets/charges?reference_id={order_id}",
            )
            if data and data.get("data"):
                charge = data["data"][0]
                return PaymentResult(
                    success=True,
                    order_id=order_id,
                    external_id=charge.get("id"),
                    status=self.STATUS_MAP.get(charge.get("status", ""), "pending"),
                    payment_type="ewallet",
                    raw_response=charge,
                )
        except GatewayError:
            logger.debug("xendit.status.ewallet_not_found", order_id=order_id)

        # If not found, return pending
        return PaymentResult(
            success=True,
            order_id=order_id,
            status="pending",
            error_message="Payment not found in any channel",
        )

    # ==========================================================================
    # CANCELLATION & REFUND
    # ==========================================================================

    async def cancel_payment(self, order_id: str) -> PaymentResult:
        """
        Cancel a payment by expiring VA or voiding e-wallet charge.

        Strategy:
        - Virtual Account: set expiration_date to now (immediately expires)
        - E-Wallet: void the charge via /ewallets/charges/{id}/void
        - Other types: return failed (cancellation not possible)
        """
        # Try to expire VA first
        try:
            va_data = await self._request(
                "GET",
                f"/callback_virtual_accounts?external_id={order_id}",
            )
            va_list = va_data if isinstance(va_data, list) else []
            if va_list:
                va = va_list[0]
                va_id = va.get("id")
                data = await self._request(
                    "PATCH",
                    f"/callback_virtual_accounts/{va_id}",
                    json_data={"expiration_date": datetime.now(UTC).isoformat()},
                )
                logger.info(
                    "xendit.cancel.va_expired",
                    order_id=order_id,
                    va_id=va_id,
                )
                return PaymentResult(
                    success=True,
                    order_id=order_id,
                    external_id=va_id,
                    status="cancelled",
                    payment_type="virtual_account",
                    raw_response=data,
                )
        except GatewayError:
            logger.debug("xendit.cancel.va_not_found", order_id=order_id)

        # Try to void e-wallet charge
        try:
            ew_data = await self._request(
                "GET",
                f"/ewallets/charges?reference_id={order_id}",
            )
            charges = ew_data.get("data", []) if isinstance(ew_data, dict) else []
            if charges:
                charge_id = charges[0].get("id")
                void_data = await self._request(
                    "POST",
                    f"/ewallets/charges/{charge_id}/void",
                    json_data={},
                )
                logger.info(
                    "xendit.cancel.ewallet_voided",
                    order_id=order_id,
                    charge_id=charge_id,
                )
                return PaymentResult(
                    success=True,
                    order_id=order_id,
                    external_id=charge_id,
                    status="cancelled",
                    payment_type="ewallet",
                    raw_response=void_data,
                )
        except GatewayError:
            logger.debug("xendit.cancel.ewallet_not_found", order_id=order_id)

        # Payment type cannot be cancelled
        logger.warning(
            "xendit.cancel.unsupported",
            order_id=order_id,
            note="Payment type does not support cancellation",
        )
        return PaymentResult(
            success=False,
            order_id=order_id,
            status="failed",
            error_message="Payment type does not support cancellation (QRIS/retail)",
        )

    async def refund_payment(
        self,
        order_id: str,
        amount: int | None = None,
        reason: str | None = None,
    ) -> PaymentResult:
        """
        Refund a settled payment via Xendit /refunds API.

        Supports: E-Wallets (OVO, Dana, ShopeePay, LinkAja), credit cards.
        Not supported: VA payments (Xendit does not offer VA refunds).

        Reference: https://developers.xendit.co/api-reference/#create-refund
        """
        # Find the charge/payment ID by querying e-wallet charges
        charge_id: str | None = None
        try:
            ew_data = await self._request(
                "GET",
                f"/ewallets/charges?reference_id={order_id}",
            )
            charges = ew_data.get("data", []) if isinstance(ew_data, dict) else []
            if charges:
                charge_id = charges[0].get("id")
        except GatewayError:
            pass

        params: dict[str, Any] = {
            "reference_id": order_id,
        }
        if charge_id:
            params["charge_id"] = charge_id  # used for ewallet refunds
        if amount:
            params["amount"] = amount
        if reason:
            params["reason"] = reason

        try:
            data = await self._request(
                "POST",
                "/refunds",
                json_data=params,
                idempotency_key=f"refund-{order_id}",
            )
            logger.info(
                "xendit.refund.success",
                order_id=order_id,
                refund_id=data.get("id"),
                amount=amount,
            )
            return PaymentResult(
                success=True,
                order_id=order_id,
                external_id=data.get("id"),
                status="refunded",
                amount=amount or data.get("refund_amount", 0),
                currency=data.get("currency", "IDR"),
                raw_response=data,
            )
        except GatewayError:
            raise
        except Exception as e:
            logger.exception(
                "xendit.refund.error",
                order_id=order_id,
                error=str(e),
            )
            msg = f"Refund failed: {e}"
            raise GatewayError(msg) from e

    # ==========================================================================
    # EXPIRATION
    # ==========================================================================

    async def expire_va(self, va_id: str) -> PaymentResult:
        """Expire/simulate expiration of a VA."""
        try:
            data = await self._request(
                "PATCH",
                f"/callback_virtual_accounts/{va_id}",
                json_data={"expiration_date": datetime.now(UTC).isoformat()},
            )

            return PaymentResult(
                success=True,
                order_id=data.get("external_id"),
                external_id=va_id,
                status="expired",
                raw_response=data,
            )
        except GatewayError:
            raise
        except Exception as e:
            msg = f"VA expiration failed: {e}"
            raise GatewayError(msg) from e
