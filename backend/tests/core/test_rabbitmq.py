import json
from unittest import mock

import aio_pika
import pytest
from app.core import rabbitmq
from app.core.config import settings


@pytest.fixture
def mock_aio_pika():
    """Mock aio_pika connect_robust and its objects."""
    # Patch the module, but don't autospec to avoid async generator confusion
    with mock.patch("app.core.rabbitmq.aio_pika", autospec=False) as mock_pika:
        # Create explicit AsyncMock for the connection function
        mock_pika.connect_robust = mock.AsyncMock()

        # Create objects that will be returned
        mock_connection = mock.AsyncMock()
        mock_channel = mock.AsyncMock()
        mock_exchange = mock.AsyncMock()

        # Setup the chain
        mock_pika.connect_robust.return_value = mock_connection
        mock_connection.channel.return_value = mock_channel
        mock_channel.declare_exchange.return_value = mock_exchange
        mock_channel.get_exchange.return_value = mock_exchange

        # Non-async properties need to be set on the mock object DIRECTLY
        mock_connection.is_closed = False
        mock_channel.is_closed = False

        # Link ExchangeType for usage in code
        mock_pika.ExchangeType.TOPIC = "topic"
        mock_pika.DeliveryMode.PERSISTENT = 2

        # Make Message constructor return a mock with the body attribute set
        def message_constructor(body, **kwargs):
            m = mock.Mock()
            m.body = body
            # Store other kwargs if needed for assertion
            for k, v in kwargs.items():
                setattr(m, k, v)
            return m

        mock_pika.Message = mock.Mock(side_effect=message_constructor)

        yield mock_pika


def test_get_rabbitmq_ssl_context_disabled():
    """Test SSL context is None when disabled."""
    with mock.patch(
        "app.core.config.Settings.effective_rabbitmq_ssl",
        new_callable=mock.PropertyMock,
    ) as mock_prop:
        mock_prop.return_value = False
        context = rabbitmq.get_rabbitmq_ssl_context()
        assert context is None


def test_get_rabbitmq_ssl_context_no_ca():
    """Test SSL context is None when enabled but no CA file."""
    with mock.patch(
        "app.core.config.Settings.effective_rabbitmq_ssl",
        new_callable=mock.PropertyMock,
    ) as mock_prop:
        mock_prop.return_value = True
        with mock.patch.object(settings, "RABBITMQ_SSL_CACERT_FILE", None):
            context = rabbitmq.get_rabbitmq_ssl_context()
            assert context is None


@mock.patch("ssl.create_default_context")
def test_get_rabbitmq_ssl_context_prod(mock_create_ctx):
    """Test SSL context creation in production."""
    mock_ctx = mock.Mock()
    mock_create_ctx.return_value = mock_ctx

    with mock.patch(
        "app.core.config.Settings.effective_rabbitmq_ssl",
        new_callable=mock.PropertyMock,
    ) as mock_prop:
        mock_prop.return_value = True
        with mock.patch.object(settings, "RABBITMQ_SSL_CACERT_FILE", "/path/to/ca.pem"):
            with mock.patch.object(settings, "ENVIRONMENT", "production"):
                context = rabbitmq.get_rabbitmq_ssl_context()

                assert context == mock_ctx


@pytest.mark.asyncio
async def test_publisher_lazy_connect(mock_aio_pika):
    """Test connection is established on first publish."""
    publisher = rabbitmq.RabbitMQPublisher()

    # Initially no connection
    assert publisher._connection is None

    await publisher.publish({"test": "data"}, "test_key")

    # Connection should be established
    assert publisher._connection is not None
    assert mock_aio_pika.connect_robust.called


@pytest.mark.asyncio
async def test_publisher_publish_success(mock_aio_pika):
    """Test successful message publishing."""
    publisher = rabbitmq.RabbitMQPublisher()

    payload = {"foo": "bar"}
    await publisher.publish(payload, "test.routing.key")

    # Verify channel and exchange interaction
    mock_connection = mock_aio_pika.connect_robust.return_value
    mock_channel = mock_connection.channel.return_value

    # Check default exchange declaration
    mock_channel.declare_exchange.assert_called_with(
        "campus.events",
        type=mock_aio_pika.ExchangeType.TOPIC,
        durable=True,
    )

    # Check retrieval of exchange for publishing
    mock_channel.get_exchange.assert_called_with("campus.events", ensure=False)

    # Check actual publish
    mock_exchange = mock_channel.get_exchange.return_value
    assert mock_exchange.publish.called

    # Verify message content
    call_args = mock_exchange.publish.call_args
    message = call_args[0][0]
    routing_key = call_args[1]["routing_key"]

    assert routing_key == "test.routing.key"
    assert json.loads(message.body) == payload
    assert message.delivery_mode == aio_pika.DeliveryMode.PERSISTENT
