
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
    stages: [
        { duration: '30s', target: 5 }, // Ramp up to 5 users
        { duration: '1m', target: 5 },  // Stay at 5 users
        { duration: '30s', target: 0 },  // Ramp down
    ],
    thresholds: {
        http_req_duration: ['p(95)<500'], // 95% of requests must complete below 500ms
    },
};

const BASE_URL = 'http://localhost:8000/api/v1';

// [PERF] Use multiple test accounts to avoid account lockout
const TEST_USERS = [
    { username: 'loadtest1@example.com', password: 'LoadTest123!' },
    { username: 'loadtest2@example.com', password: 'LoadTest123!' },
    { username: 'loadtest3@example.com', password: 'LoadTest123!' },
    { username: 'loadtest4@example.com', password: 'LoadTest123!' },
    { username: 'loadtest5@example.com', password: 'LoadTest123!' },
];

export default function () {
    // Select user based on VU ID (each VU gets dedicated account)
    const userIndex = (__VU - 1) % TEST_USERS.length;
    const user = TEST_USERS[userIndex];

    // 1. Login
    const formData = {
        username: user.username,
        password: user.password,
    };

    const loginRes = http.post(`${BASE_URL}/login/access-token`, formData);

    const loginOk = check(loginRes, {
        'login status is 200': (r) => r.status === 200,
        'token present': (r) => r.json('access_token') !== undefined && r.json('access_token') !== '',
    });

    // Only proceed if login succeeded
    if (!loginOk) {
        console.log(`Login failed for ${user.username}: ${loginRes.status} - ${loginRes.body}`);
        return;
    }

    const token = loginRes.json('access_token');

    const authHeaders = {
        headers: {
            Authorization: `Bearer ${token}`,
        },
    };

    sleep(0.5);

    // 2. Get User Profile
    const profileRes = http.get(`${BASE_URL}/auth/me`, authHeaders);
    check(profileRes, {
        'profile status is 200': (r) => r.status === 200,
    });

    sleep(0.5);
}
