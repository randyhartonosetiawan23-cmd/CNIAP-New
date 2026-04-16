# User Acceptance Testing (UAT) Guide - CNIAP Enterprise

This guide outlines the steps to perform UAT on the Campus Network Intelligence & Automation Platform (CNIAP) using the production-ready Docker environment.

## 1. Environment Setup

### Prerequisites
- Docker & Docker Compose installed
- Git
- Valid `.env` files (Production)

### Start Production Stack
Run the following command to spin up the optimized production stack:

```bash
# Build and start services in detached mode
docker compose -f docker-compose.prod.yml up --build -d
```

### Verify Services
Check if all containers are healthy:
```bash
docker compose -f docker-compose.prod.yml ps
```
You should see `cniap-frontend`, `cniap-backend`, `cniap-db`, and `cniap-redis` in `Up (healthy)` state.

---

## 2. Test Scenarios

### A. Core Authentication (Zero Trust)
1.  **Login**: Access `http://localhost:3000`. Login with valid credentials.
2.  **MFA**: Verify MFA prompt if enabled (or enable it in Settings).
3.  **Roles**: Login as Admin vs Standard User. Verify access control to Settings/Audit pages.
4.  **Session Security**: check that JWT is rotating and `httpOnly` cookies are set.

### B. Network Intelligence (New Features)
1.  **Top Websites**:
    *   Navigate to **Analytics**.
    *   Verify the "Top Visited Websites" widget loads mock data.
    *   Check for domains like `google.com`, `youtube.com`.
2.  **Traffic Trends (AI)**:
    *   Navigate to **Dashboard** or **Analytics**.
    *   Verify "Future Trends (AI)" widget shows Growth/Decline stats.
3.  **Security Early Warning**:
    *   Wait for 10-20 seconds or refresh.
    *   Verify if "Security Early Warning" widget shows any simulated anomalies (e.g., Traffic Spike, Port Scan).

### C. Visualizations (ECharts)
1.  **Topology**: Go to **Infrastructure**. Verify TreeMap (Building/Floor) loads.
2.  **Sankey**: Verify Traffic Flow Sankey diagram.
3.  **Metrics**: Go to **NOC**. Verify Real-time Gauges and Heatmaps.

### D. Performance & Stability
1.  **Load**: Open multiple tabs. Ensure the dashboard remains responsive.
2.  **Responsiveness**: Resize browser window. Verify Mobile/Tablet layouts (Neumorphism should adapt).

---

## 3. Reporting Issues

If any anomalies are found during UAT, please record:
1.  **Step-by-step reproduction**.
2.  **Screenshot** of the UI or Error.
3.  **Browser Console Logs** (F12).
4.  **Backend Logs**: `docker logs cniap-backend --tail 50`.

## 4. Teardown

To stop the production environment:
```bash
docker compose -f docker-compose.prod.yml down
```
