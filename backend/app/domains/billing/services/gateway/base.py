"""
Payment Gateway Base - CNIAP Enterprise v0.9

Abstract base class for payment gateway integrations.
All gateway implementations must inherit from this.
"""

import hashlib
import hmac
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from enum import StrEnum
from typing import TYPE_CHECKING, Any

from structlog import get_logger

if TYPE_CHECKING:
    from datetime import datetime

logger = get_logger("gateway.base")


class GatewayError(Exception):
    """Base exception for gateway errors."""

    def __init__(
        self,
        message: str,
        code: str | None = None,
        response: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message)
        self.code = code
        self.response = response or {}


class GatewayConnectionError(GatewayError):
    """Network/connection error with gateway."""


class GatewayAuthError(GatewayError):
    """Authentication error (invalid API key)."""


class GatewayValidationError(GatewayError):
    """Validation error from gateway."""


class PaymentType(StrEnum):
    """Supported payment types across gateways."""

    BANK_TRANSFER = "bank_transfer"
    VIRTUAL_ACCOUNT = "virtual_account"
    EWALLET = "ewallet"
    CREDIT_CARD = "credit_card"
    CONVENIENCE_STORE = "convenience_store"
    QRIS = "qris"
    DIRECT_DEBIT = "direct_debit"


@dataclass
class CustomerDetails:
    """Customer information for payment."""

    name: str
    email: str | None = None
    phone: str | None = None
    customer_id: str | None = None


@dataclass
class ItemDetails:
    """Item being purchased."""

    id: str
    name: str
    price: int  # In smallest currency unit (e.g., IDR Rupiah)
    quantity: int = 1
    category: str | None = None


@dataclass
class PaymentRequest:
    """Unified payment request structure."""

    order_id: str
    amount: int  # Total amount in smallest currency unit
    currency: str = "IDR"
    payment_type: PaymentType | None = None
    payment_method: str | None = None  # Specific method (bca_va, gopay, etc.)
    customer: CustomerDetails | None = None
    items: list[ItemDetails] = field(default_factory=list)
    callback_url: str | None = None
    redirect_url: str | None = None
    expiry_minutes: int = 1440  # 24 hours default
    metadata: dict[str, Any] = field(default_factory=dict)


@dataclass
class PaymentResult:
    """Unified payment result structure."""

    success: bool
    order_id: str
    external_id: str | None = None
    status: str = "pending"
    payment_type: str | None = None
    payment_method: str | None = None
    amount: int = 0
    currency: str = "IDR"

    # Payment URLs/codes
    redirect_url: str | None = None
    qr_code_url: str | None = None
    payment_code: str | None = None
    va_number: str | None = None
    deep_link_url: str | None = None

    # Timestamps
    created_at: datetime | None = None
    expires_at: datetime | None = None

    # Raw response from gateway
    raw_response: dict[str, Any] = field(default_factory=dict)
    error_message: str | None = None


@dataclass
class CallbackResult:
    """Result of callback/webhook verification."""

    valid: bool
    order_id: str | None = None
    external_id: str | None = None
    status: str | None = None
    amount: int | None = None
    payment_type: str | None = None
    payment_method: str | None = None
    paid_at: datetime | None = None
    raw_data: dict[str, Any] = field(default_factory=dict)
    error_message: str | None = None


class PaymentGateway(ABC):
    """
    Abstract base class for payment gateway integrations.

    All gateway implementations must:
    1. Implement create_payment() for initiating payments
    2. Implement verify_callback() for webhook validation
    3. Implement check_status() for payment status polling
    4. Optionally implement cancel_payment() and refund_payment()
    """

    def __init__(
        self,
        server_key: str,
        client_key: str | None = None,
        is_production: bool = False,
    ) -> None:
        """
        Initialize gateway with API credentials.

        Args:
            server_key: Server/secret API key
            client_key: Client/public API key (optional)
            is_production: Use production environment
        """
        self.server_key = server_key
        self.client_key = client_key
        self.is_production = is_production

    @property
    @abstractmethod
    def name(self) -> str:
        """Gateway name identifier."""

    @property
    def supports_cancel(self) -> bool:
        """
        Whether this gateway supports payment cancellation.

        Override and return True in subclasses that implement cancel_payment().
        """
        return False

    @property
    def supports_refund(self) -> bool:
        """
        Whether this gateway supports payment refunds.

        Override and return True in subclasses that implement refund_payment().
        """
        return False

    @property
    @abstractmethod
    def base_url(self) -> str:
        """Base URL for API calls."""

    @abstractmethod
    async def create_payment(self, request: PaymentRequest) -> PaymentResult:
        """
        Create a new payment transaction.

        Args:
            request: Payment request details

        Returns:
            PaymentResult with payment URLs/codes

        Raises:
            GatewayError: On gateway error
        """

    @abstractmethod
    async def verify_callback(
        self,
        payload: dict[str, Any],
        signature: str | None = None,
        headers: dict[str, str] | None = None,
    ) -> CallbackResult:
        """
        Verify and parse callback/webhook from gateway.

        Args:
            payload: Callback body data
            signature: Signature header value
            headers: All request headers

        Returns:
            CallbackResult with parsed notification data

        Raises:
            GatewayError: On verification failure
        """

    @abstractmethod
    async def check_status(self, order_id: str) -> PaymentResult:
        """
        Check payment status by order ID.

        Args:
            order_id: Our internal order ID

        Returns:
            PaymentResult with current status
        """

    async def cancel_payment(self, order_id: str) -> PaymentResult:
        """
        Cancel a pending payment.

        Override in subclass if gateway supports cancellation.
        """
        msg = f"{self.name} does not support payment cancellation"
        raise NotImplementedError(msg)

    async def refund_payment(
        self,
        order_id: str,
        amount: int | None = None,
        reason: str | None = None,
    ) -> PaymentResult:
        """
        Refund a paid transaction.

        Override in subclass if gateway supports refunds.
        """
        msg = f"{self.name} does not support refunds"
        raise NotImplementedError(msg)

    # ==========================================================================
    # UTILITY METHODS
    # ==========================================================================

    def generate_signature(self, data: str, key: str) -> str:
        """Generate HMAC-SHA512 signature."""
        return hmac.new(
            key.encode("utf-8"),
            data.encode("utf-8"),
            hashlib.sha512,
        ).hexdigest()

    def verify_signature(self, data: str, signature: str, key: str) -> bool:
        """Verify HMAC-SHA512 signature."""
        expected = self.generate_signature(data, key)
        return hmac.compare_digest(expected, signature)

    def generate_sha512(self, data: str) -> str:
        """Generate SHA512 hash."""
        return hashlib.sha512(data.encode("utf-8")).hexdigest()
