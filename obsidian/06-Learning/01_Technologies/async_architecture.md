# Async Architecture: TaskIQ & RabbitMQ

## 1. The Need for Async Workers
The Backend API (FastAPI) must respond reliably in < 200ms.
**Problem**: Generating a PDF Invoice or Sending an Email takes 2-5 seconds. Doing this in the API blocks the user.
**Solution**: Offload to a background worker.

## 2. RabbitMQ (The Broker)
RabbitMQ is a message broker implementing the **AMQP** protocol.
- **Role**: It acts as the "Post Office". It accepts messages ("Send Email to User X") and holds them until a Worker is free.
- **Durability**: Messages are persisted to disk. If the Worker crashes, the message is not lost; it is redelivered when the Worker restarts.
- **Exchanges & Queues**:
    - **Exchange**: Routes messages.
    - **Queue**: Holds messages for consumers.

## 3. TaskIQ (The Task Library)
TaskIQ is an asynchronous distributed task queue for Python.
- **Why not Celery?**: Celery is older and struggles with Python's modern `async/await` loop. TaskIQ is built for `async`.
- **Broker-Agnostic**: We use `taskiq-rabbitmq` to talk to RabbtMQ.

### Workflow Example
1.  **Producer (FastAPI)**:
    ```python
    await send_email_task.kiq(user_id=101, template="welcome")
    ```
    This sends a JSON message to RabbitMQ. Returns immediately.

2.  **Broker (RabbitMQ)**:
    Queues the message in `default_queue`.

3.  **Consumer (TaskIQ Worker)**:
    - Independent process checking RabbitMQ.
    - Picks up the message.
    - Executes the function `send_email_task`.
    - Updates status in Redis (Result Backend).

## 4. The Scheduler
TaskIQ also includes a Scheduler for periodic tasks (CRON jobs).
- **Usage**:
    - "Generate Monthly Invoices" (1st of Month).
    - "Sync Redis Counters to DB" (Every 10 mins).
