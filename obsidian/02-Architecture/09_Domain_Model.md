# Domain Model (Business Logic Layer)

This Class Diagram represents the **Application Domain Model**, focusing on business objects and their relationships, rather than just database tables.

```mermaid
classDiagram
    class User {
        +UUID id
        +String username
        +check_password()
        +has_permission()
        +is_active()
    }

    class Role {
        +String name
        +List permissions
    }

    class Subscription {
        +Plan plan
        +DateTime start_date
        +DateTime end_date
        +is_expired()
        +remaining_quota()
    }

    class Plan {
        +String name
        +Integer speed_limit
        +Decimal price
    }

    class Session {
        +Nas nas
        +DateTime start_time
        +BigInt input_octets
        +BigInt output_octets
        +terminate(reason)
    }

    class Nas {
        +IPAddress ip
        +String secret
        +disconnect_user(session)
    }

    class PolicyEngine {
        +evaluate(user, context)
        +determine_vlan()
        +determine_bandwidth()
    }

    %% Relationships
    User "1" --> "1" Role : has
    User "1" --> "0.." Subscription : owns
    Subscription "1" --> "1" Plan : based on
    User "1" --> "0.." Session : strict
    Session "1" --> "1" Nas : occurs on
    Nas ..> Session : manages

    PolicyEngine ..> User : evaluates
    PolicyEngine ..> Subscription : checks
```
