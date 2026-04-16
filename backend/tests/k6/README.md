# k6 Load Testing for CNIAP Enterprise

This directory contains k6 load testing scripts for benchmarking the CNIAP Enterprise API.

## Prerequisites

Install k6:
```bash
# Ubuntu/Debian
sudo gpg -k
sudo gpg --no-default-keyring --keyring /usr/share/keyrings/k6-archive-keyring.gpg --keyserver hkp://keyserver.ubuntu.com:80 --recv-keys C5AD17C747E3415A3642D57D77C6C491D6AC1D69
echo "deb [signed-by=/usr/share/keyrings/k6-archive-keyring.gpg] https://dl.k6.io/deb stable main" | sudo tee /etc/apt/sources.list.d/k6.list
sudo apt-get update
sudo apt-get install k6

# macOS
brew install k6

# Docker
docker run --rm -i grafana/k6 run - <script.js
```

## Running Tests

### Basic API Load Test
```bash
# Default configuration (10 VUs, 1 minute)
k6 run load_test_api.js

# Custom configuration
k6 run --vus 50 --duration 5m load_test_api.js

# With custom base URL
k6 run -e BASE_URL=http://localhost:8000 load_test_api.js

# With custom credentials
k6 run -e USERNAME=admin -e PASSWORD=mypass load_test_api.js
```

### Output to JSON
```bash
k6 run --out json=results.json load_test_api.js
```

## Test Scripts

| Script | Description |
|--------|-------------|
| `load_test_api.js` | API endpoint load testing (login, users, sessions) |

## Metrics Collected

- `http_req_duration` - Request duration
- `login_duration` - Login endpoint duration
- `api_duration` - API endpoint duration
- `errors` - Error rate

## Thresholds

- 95th percentile response time < 500ms
- Error rate < 10%

## Example Output

```
=== CNIAP Enterprise API Load Test Results ===

Total Requests: 500
Failed Requests: 0
Avg Response Time: 45.32ms
95th Percentile: 120.50ms
Max Response Time: 250.00ms

Login Avg: 85.20ms
API Avg: 35.10ms
```
