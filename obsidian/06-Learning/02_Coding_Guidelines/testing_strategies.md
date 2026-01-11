# Testing Strategies: The Robustness Shield

A bug found in Production costs 100x more than a bug found in Testing.

## 1. Pytest Framework
We use `pytest` because it's boilerplate-free (unlike `unittest`).

### Fixtures (`conftest.py`)
Fixtures setup the environment.
```python
@pytest.fixture
def client():
    # Setup: Create Test DB, Override Dependency
    app.dependency_overrides[get_session] = override_get_session
    yield TestClient(app)
    # Teardown: Drop DB tables
```
*Code runs before `yield` is Setup. Code after `yield` is Teardown.*

## 2. Integration vs Unit Tests

### Unit Tests (Fast, Isolated)
Test a single function logic.
- **Example**: Testing `calculate_tax(100)` returns `110`.
- **Requirements**: No Database, No Network. Mock everything.

### Integration Tests (Real World)
Test the API endpoint.
- **Example**: POST `/users` saves to DB and returns 200.
- **Requirements**: Needs a real (Dockerized) Test Database.

## 3. Mocking (The Art of Faking)
We cannot let tests send real emails or charge real credit cards.

**Using `unittest.mock`**:
```python
def test_billing(mocker):
    # Mock the Stripe API
    mock_stripe = mocker.patch("services.stripe.charge", return_value=True)
    
    response = client.post("/pay")
    
    assert response.status_code == 200
    mock_stripe.assert_called_once()
```
