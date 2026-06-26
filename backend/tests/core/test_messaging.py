import uuid
from unittest.mock import AsyncMock, patch

import orjson
import pytest
from app.common.schemas.messages_schema import (
    CoARequest,
    MessageEnvelope,
)
from app.core.messaging import (
    _publish_message,
    parse_message,
    send_to_go_engine,
    send_to_rust_engine,
    wait_for_result,
)
from pydantic import ValidationError


@pytest.fixture
def sample_message():
    return CoARequest(
        task_id=str(uuid.uuid4()),
        action="disconnect",
        session_id=123,
        nas_ip="192.168.1.1",
        username="user1",
        acct_session_id="session1",
        secret="valid-testing-secret",
    )


@pytest.fixture
def mock_broker():
    mock_publisher = AsyncMock()
    mock_channel = AsyncMock()
    mock_exchange = AsyncMock()
    mock_channel.declare_exchange.return_value = mock_exchange
    mock_publisher._get_channel.return_value = mock_channel

    with patch("app.core.rabbitmq.rabbitmq_publisher", mock_publisher):
        yield mock_publisher, mock_channel, mock_exchange


@pytest.mark.asyncio
async def test_publish_message_success(sample_message, mock_broker):
    _, channel, exchange = mock_broker

    msg_id = await _publish_message(
        queue="test_queue",
        message=sample_message,
        source="fastapi",
        destination="go_engine",
        correlation_id="1234",
    )

    assert isinstance(msg_id, str)
    assert len(msg_id) > 10

    channel.declare_exchange.assert_called_once()
    exchange.publish.assert_called_once()

    # Verify published message
    published_msg = exchange.publish.call_args[0][0]
    raw_body = published_msg.body
    parsed = orjson.loads(raw_body)

    assert parsed["message_id"] == msg_id
    assert parsed["source"] == "fastapi"
    assert parsed["destination"] == "go_engine"
    assert parsed["message_type"] == "CoARequest"
    assert parsed["correlation_id"] == "1234"


@pytest.mark.asyncio
async def test_publish_message_broker_uninitialized(sample_message):
    mock_publisher = AsyncMock()
    mock_publisher._get_channel.side_effect = Exception("not connected")

    with patch("app.core.rabbitmq.rabbitmq_publisher", mock_publisher):
        with pytest.raises(Exception, match="not connected"):
            await _publish_message(
                queue="test_queue",
                message=sample_message,
                source="fastapi",
                destination="go_engine",
                correlation_id=None,
            )


@pytest.mark.asyncio
async def test_publish_message_publish_error(sample_message, mock_broker):
    _, _channel, exchange = mock_broker
    exchange.publish.side_effect = Exception("Publish error")

    with pytest.raises(Exception, match="Publish error"):
        await _publish_message(
            queue="test_queue",
            message=sample_message,
            source="fastapi",
            destination="go_engine",
            correlation_id=None,
        )


@pytest.mark.asyncio
async def test_send_to_go_engine(sample_message):
    with patch(
        "app.core.messaging._publish_message",
        new_callable=AsyncMock,
    ) as mock_pub:
        mock_pub.return_value = "msg123"

        res = await send_to_go_engine(
            queue="q",
            message=sample_message,
            correlation_id="c",
        )

        assert res == "msg123"
        mock_pub.assert_called_once_with(
            queue="q",
            message=sample_message,
            source="fastapi",
            destination="go_engine",
            correlation_id="c",
        )


@pytest.mark.asyncio
async def test_send_to_rust_engine(sample_message):
    with patch(
        "app.core.messaging._publish_message",
        new_callable=AsyncMock,
    ) as mock_pub:
        mock_pub.return_value = "msg456"

        res = await send_to_rust_engine(
            queue="q2",
            message=sample_message,
            correlation_id="c2",
        )

        assert res == "msg456"
        mock_pub.assert_called_once_with(
            queue="q2",
            message=sample_message,
            source="fastapi",
            destination="rust_engine",
            correlation_id="c2",
        )


@pytest.mark.asyncio
async def test_wait_for_result_success():
    with patch("app.core.cache.cache.get") as mock_cache:
        # Simulate taking a moment to return result
        mock_cache.side_effect = [None, None, {"status": "ok"}]

        result = await wait_for_result(task_id="t1", result_queue="r1", timeout=1.0)

        assert result == {"status": "ok"}
        assert mock_cache.call_count == 3
        mock_cache.assert_called_with("taskiq:result:t1", db_index=1)


@pytest.mark.asyncio
async def test_wait_for_result_timeout():
    with patch("app.core.cache.cache.get") as mock_cache:
        mock_cache.return_value = None  # Always none

        result = await wait_for_result(task_id="t1", result_queue="r1", timeout=0.2)

        assert result is None
        assert mock_cache.call_count > 0


def test_parse_message_success(sample_message):
    env = MessageEnvelope(
        message_id="1",
        source="go_engine",
        destination="fastapi",
        message_type="CoARequest",
        payload=sample_message.model_dump(mode="json"),
    )

    parsed = parse_message(env.model_dump(mode="json"))

    assert isinstance(parsed, CoARequest)
    assert parsed.username == "user1"


def test_parse_message_unknown_type():
    env = {
        "message_id": "1",
        "source": "go_engine",
        "destination": "fastapi",
        "message_type": "UnknownType123",  # explicitly not in MESSAGE_TYPES
        "payload": {},
    }

    with pytest.raises(ValueError, match="Unknown message type"):
        parse_message(env)


def test_parse_message_invalid_payload(sample_message):
    env = MessageEnvelope(
        message_id="1",
        source="go_engine",
        destination="fastapi",
        message_type="CoARequest",
        payload={"invalid": "schema"},  # missing required CoARequest fields
    )

    with pytest.raises((ValidationError, ValueError)):
        parse_message(env.model_dump(mode="json"))
