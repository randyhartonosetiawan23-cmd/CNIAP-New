# Component Diagram (C4 Level 3)

This diagram opens up the "Backend API" container to show its internal structure. It follows the **Service-Repository Pattern**.

## 1. Backend Components

```mermaid
classDiagram
    class BillingController {
        +generate_voucher()
        +process_payment()
    }
    class BillingService {
        +create_invoice()
        +validate_payment()
    }
    class TransactionRepo {
        +save()
        +find_by_id()
    }
    class PaymentGateway {
        <<Interface>>
        +charge_credit_card()
    }
    class Midtrans {
        +charge_credit_card()
    }

    BillingController --> BillingService : Uses
    BillingService --> TransactionRepo : Uses
    BillingService --> PaymentGateway : Uses
    Midtrans ..|> PaymentGateway : Implements
    TransactionRepo --> SQLModel : Persists
```

## 2. Explanation
- **Controllers**: Handle HTTP Requests, Parse JSON (Pydantic), Return Standard Responses.
- **Services**: Contain Business Logic (e.g., "If quota < 0, block user"). **Never imports HTTP libs**.
- **Repositories**: Handle DB SQL queries.
- **Interfaces**: `PaymentGateway` allows us to swap Midtrans for Stripe without changing the Service.
