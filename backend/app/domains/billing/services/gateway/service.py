"""
Gateway Service - CNIAP Enterprise v2.3.0

Unified service for managing payment gateways.
Provides factory pattern for gateway selection and configuration management.
"""


from functools import lru_cache
from typing import ClassVar

from structlog import get_logger

from app.core.config import settings
from app.domains.billing.models.payment import PaymentProvider
from app.domains.billing.services.gateway.base import (
    GatewayError,
    PaymentGateway,
)
from app.domains.billing.services.gateway.midtrans import MidtransGateway
from app.domains.billing.services.gateway.xendit import XenditGateway

logger = get_logger("gateway.service")


class GatewayService:
    """
    Factory and management service for payment gateways.

    Provides:
    - Gateway instantiation with proper credentials
    - Provider selection based on payment method
    - Fallback handling
    """

    _gateways: ClassVar[dict[PaymentProvider, PaymentGateway]] = {}

    def __init__(self) -> None:
        """Initialize gateway service with configured gateways."""
        self._initialize_gateways()

    def _initialize_gateways(self) -> None:
        """Initialize all configured payment gateways."""
        # Initialize Midtrans if configured
        if getattr(settings, "MIDTRANS_SERVER_KEY", None):
            try:
                self._gateways[PaymentProvider.MIDTRANS] = MidtransGateway(
                    server_key=settings.MIDTRANS_SERVER_KEY,
                    client_key=getattr(settings, "MIDTRANS_CLIENT_KEY", None),
                    is_production=getattr(settings, "MIDTRANS_IS_PRODUCTION", False),
                    merchant_id=getattr(settings, "MIDTRANS_MERCHANT_ID", None),
                )
                logger.info(
                    "gateway.midtrans_initialized",
                    production=getattr(settings, "MIDTRANS_IS_PRODUCTION", False),
                )
            except Exception as e:
                logger.warning("gateway.midtrans_init_failed", error=str(e))

        # Initialize Xendit if configured
        if getattr(settings, "XENDIT_API_KEY", None):
            try:
                self._gateways[PaymentProvider.XENDIT] = XenditGateway(
                    server_key=settings.XENDIT_API_KEY,
                    is_production=getattr(settings, "XENDIT_IS_PRODUCTION", False),
                    webhook_token=getattr(settings, "XENDIT_WEBHOOK_TOKEN", None),
                )
                logger.info(
                    "gateway.xendit_initialized",
                    production=getattr(settings, "XENDIT_IS_PRODUCTION", False),
                )
            except Exception as e:
                logger.warning("gateway.xendit_init_failed", error=str(e))

    def get_gateway(self, provider: PaymentProvider) -> PaymentGateway:
        """
        Get gateway instance for a provider.

        Args:
            provider: Payment provider enum

        Returns:
            PaymentGateway instance

        Raises:
            GatewayError: If provider not configured
        """
        if provider == PaymentProvider.MANUAL:
            msg = "Manual payments don't use a gateway"
            raise GatewayError(
                msg,
                code="MANUAL_PROVIDER",
            )

        gateway = self._gateways.get(provider)
        if not gateway:
            msg = f"Gateway not configured: {provider.value}"
            raise GatewayError(
                msg,
                code="GATEWAY_NOT_CONFIGURED",
            )

        return gateway

    def get_available_providers(self) -> list[PaymentProvider]:
        """Get list of configured/available providers."""
        providers = [PaymentProvider.MANUAL]  # Manual always available
        providers.extend(self._gateways.keys())
        return providers

    def is_provider_available(self, provider: PaymentProvider) -> bool:
        """Check if a provider is configured and available."""
        if provider == PaymentProvider.MANUAL:
            return True
        return provider in self._gateways

    def get_provider_for_method(self, payment_method: str) -> PaymentProvider:
        """
        Determine best provider for a payment method.

        Args:
            payment_method: Payment method code (e.g., 'bca_va', 'gopay')

        Returns:
            Recommended PaymentProvider
        """
        method = payment_method.lower()

        # Check Midtrans methods
        midtrans_methods = {
            "gopay",
            "shopeepay",
            "qris",
            "credit_card",
            "cc",
            "bca_va",
            "bni_va",
            "bri_va",
            "mandiri_va",
            "permata_va",
            "indomaret",
            "alfamart",
        }

        # Check Xendit methods
        xendit_methods = {
            "ovo",
            "dana",
            "linkaja",
            "astrapay",
            "jeniuspay",
            "bca",
            "bni",
            "bri",
            "mandiri",
            "permata",
            "bsi",
            "bjb",
            "cimb",
        }

        # Prefer Midtrans for supported methods
        if method in midtrans_methods and PaymentProvider.MIDTRANS in self._gateways:
            return PaymentProvider.MIDTRANS

        # Use Xendit for its supported methods
        if method in xendit_methods and PaymentProvider.XENDIT in self._gateways:
            return PaymentProvider.XENDIT

        # Fallback: use any available gateway
        if PaymentProvider.MIDTRANS in self._gateways:
            return PaymentProvider.MIDTRANS
        if PaymentProvider.XENDIT in self._gateways:
            return PaymentProvider.XENDIT

        return PaymentProvider.MANUAL


@lru_cache
def get_gateway_service() -> GatewayService:
    """Get singleton gateway service instance."""
    return GatewayService()


# Singleton instance
gateway_service = get_gateway_service()
