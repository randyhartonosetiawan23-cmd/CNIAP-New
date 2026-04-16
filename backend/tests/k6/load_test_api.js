/**
 * k6 Load Test - CNIAP Enterprise API
 * 
 * Tests API performance under load:
 * - Login endpoint
 * - RADIUS user list
 * - Session monitoring
 * 
 * Run: k6 run load_test_api.js
 * With options: k6 run --vus 10 --duration 30s load_test_api.js
 */

import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { Rate, Trend } from 'k6/metrics';

// Custom metrics
const errorRate = new Rate('errors');
const loginDuration = new Trend('login_duration');
const apiDuration = new Trend('api_duration');

// Test configuration
export const options = {
    // Ramp up to 10 VUs over 30 seconds, maintain for 1 minute, ramp down
    stages: [
        { duration: '30s', target: 10 },  // Ramp up
        { duration: '1m', target: 10 },   // Maintain
        { duration: '10s', target: 0 },   // Ramp down
    ],
    thresholds: {
        http_req_duration: ['p(95)<500'],  // 95% of requests under 500ms
        errors: ['rate<0.1'],               // Error rate under 10%
    },
};

// Configuration
const BASE_URL = __ENV.BASE_URL || 'http://localhost:8000';
const USERNAME = __ENV.USERNAME || 'kuroshin';
const PASSWORD = __ENV.PASSWORD || 'Admin123!@#test';

// Helper function to get auth token
function getAuthToken() {
    const loginRes = http.post(
        `${BASE_URL}/api/v1/auth/login`,
        JSON.stringify({
            username: USERNAME,
            password: PASSWORD,
        }),
        {
            headers: { 'Content-Type': 'application/json' },
        }
    );

    if (loginRes.status === 200) {
        const body = JSON.parse(loginRes.body);
        return body.access_token;
    }
    return null;
}

// Main test function
export default function () {
    let token = null;

    group('Authentication', function () {
        // Test 1: Login
        const loginStart = Date.now();
        const loginRes = http.post(
            `${BASE_URL}/api/v1/auth/login`,
            JSON.stringify({
                username: USERNAME,
                password: PASSWORD,
            }),
            {
                headers: { 'Content-Type': 'application/json' },
            }
        );
        loginDuration.add(Date.now() - loginStart);

        const loginSuccess = check(loginRes, {
            'login status is 200': (r) => r.status === 200,
            'login returns token': (r) => {
                try {
                    const body = JSON.parse(r.body);
                    token = body.access_token;
                    return token !== undefined;
                } catch (e) {
                    return false;
                }
            },
        });

        errorRate.add(!loginSuccess);
    });

    sleep(0.5);

    if (token) {
        const headers = {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
        };

        group('API Endpoints', function () {
            // Test 2: Health check
            const healthRes = http.get(`${BASE_URL}/health`);
            check(healthRes, {
                'health status is 200': (r) => r.status === 200,
            });

            // Test 3: RADIUS users list
            const usersStart = Date.now();
            const usersRes = http.get(
                `${BASE_URL}/api/v1/radius/users`,
                { headers }
            );
            apiDuration.add(Date.now() - usersStart);

            const usersSuccess = check(usersRes, {
                'users endpoint returns 200': (r) => r.status === 200,
            });
            errorRate.add(!usersSuccess);

            // Test 4: Session count
            const sessionsRes = http.get(
                `${BASE_URL}/api/v1/radius/sessions/count`,
                { headers }
            );
            check(sessionsRes, {
                'sessions count returns 200': (r) => r.status === 200,
            });
        });
    }

    sleep(1);
}

// Summary handler
export function handleSummary(data) {
    return {
        'stdout': textSummary(data, { indent: ' ', enableColors: true }),
        'summary.json': JSON.stringify(data),
    };
}

function textSummary(data, options) {
    const { metrics, root_group } = data;

    let summary = '\n=== CNIAP Enterprise API Load Test Results ===\n\n';

    summary += `Total Requests: ${metrics.http_reqs.values.count}\n`;
    summary += `Failed Requests: ${metrics.http_req_failed?.values.passes || 0}\n`;
    summary += `Avg Response Time: ${metrics.http_req_duration.values.avg.toFixed(2)}ms\n`;
    summary += `95th Percentile: ${metrics.http_req_duration.values['p(95)']?.toFixed(2) || 'N/A'}ms\n`;
    summary += `Max Response Time: ${metrics.http_req_duration.values.max.toFixed(2)}ms\n`;

    if (metrics.login_duration) {
        summary += `\nLogin Avg: ${metrics.login_duration.values.avg.toFixed(2)}ms\n`;
    }
    if (metrics.api_duration) {
        summary += `API Avg: ${metrics.api_duration.values.avg.toFixed(2)}ms\n`;
    }

    return summary;
}
