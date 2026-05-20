// [DATE: 2026-05-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Created a script to test the MikroTik REST API using the JS fetch API
// REASON  : User requested a utility script to test MikroTik RouterOS v7 REST API via fetch
// IMPACT  : none (scratch/utility script)
// REF     : none

/**
 * MikroTik REST API Testing Script using native Fetch API
 * Compatible with Node.js (v18+) and Web Browsers.
 */

// Configuration - Use environment variables or edit these values
const MIKROTIK_CONFIG = {
    // Replace with your MikroTik IP or domain (e.g., '192.168.88.1' or 'hotspot.politala.ac.id')
    host: typeof process !== 'undefined' ? (process.env.MIKROTIK_HOST || '10.200.0.254') : '10.200.0.254',
    // RouterOS REST API port (default is 443 for HTTPS, or 80 for HTTP if SSL is disabled)
    port: typeof process !== 'undefined' ? (process.env.MIKROTIK_PORT || '443') : '443',
    // Protocol ('https' or 'http')
    protocol: typeof process !== 'undefined' ? (process.env.MIKROTIK_PROTOCOL || 'https') : 'https',
    // Credentials
    username: typeof process !== 'undefined' ? (process.env.MIKROTIK_USER || 'admin') : 'admin',
    password: typeof process !== 'undefined' ? (process.env.MIKROTIK_PASSWORD || 'password_here') : 'password_here'
};

// Base URL for MikroTik REST API
const BASE_URL = `${MIKROTIK_CONFIG.protocol}://${MIKROTIK_CONFIG.host}:${MIKROTIK_CONFIG.port}/rest`;

// Basic Authentication Token (Base64)
// Node.js and Browser compatible Base64 encoding
const getAuthHeader = () => {
    const credentials = `${MIKROTIK_CONFIG.username}:${MIKROTIK_CONFIG.password}`;
    if (typeof btoa === 'function') {
        return `Basic ${btoa(credentials)}`;
    } else {
        return `Basic ${Buffer.from(credentials).toString('base64')}`;
    }
};

// Main fetch helper
async function callMikrotikAPI(endpoint, method = 'GET', body = null) {
    const url = `${BASE_URL}${endpoint}`;
    const headers = {
        'Authorization': getAuthHeader(),
        'Accept': 'application/json'
    };

    if (body) {
        headers['Content-Type'] = 'application/json';
    }

    // For Node.js (ignore self-signed TLS cert warning if testing locally)
    let fetchOptions = {
        method,
        headers,
        body: body ? JSON.stringify(body) : null
    };

    // [TECHNICAL ASSUMPTION] Self-signed certificates on MikroTik router require rejecting unauthorized checks in Node.js environment
    if (typeof process !== 'undefined' && MIKROTIK_CONFIG.protocol === 'https') {
        process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
    }

    try {
        console.log(`[REQUEST] Sending ${method} to ${url}...`);
        const response = await fetch(url, fetchOptions);
        
        console.log(`[RESPONSE] Status: ${response.status} ${response.statusText}`);
        
        if (!response.ok) {
            const errText = await response.text();
            throw new Error(`HTTP ${response.status}: ${errText || 'No error message returned'}`);
        }
        
        const data = await response.json();
        return data;
    } catch (error) {
        console.error(`[ERROR] Request failed for ${endpoint}:`, error.message);
        throw error;
    }
}

// Run the tests
async function runTests() {
    console.log('=== Starting MikroTik REST API Test ===');
    console.log(`Target Router: ${BASE_URL}`);
    console.log(`Username: ${MIKROTIK_CONFIG.username}`);
    
    try {
        // Test 1: Get System Identity
        console.log('\n--- Test 1: Fetching System Identity ---');
        const identity = await callMikrotikAPI('/system/identity');
        console.log('System Identity Result:', identity);

        // Test 2: Get Interfaces
        console.log('\n--- Test 2: Fetching Interfaces ---');
        const interfaces = await callMikrotikAPI('/interface?.proplist=name,type,disabled,running');
        console.log(`Found ${interfaces.length} interfaces. Top 3 interfaces:`);
        console.table(interfaces.slice(0, 3));

        // Test 3: Get Active Hotspot Users
        console.log('\n--- Test 3: Fetching Active Hotspot Users ---');
        const activeUsers = await callMikrotikAPI('/ip/hotspot/active');
        console.log(`Total Active Hotspot Users: ${activeUsers.length}`);
        if (activeUsers.length > 0) {
            console.table(activeUsers.map(u => ({
                user: u.user,
                address: u.address,
                mac: u['mac-address'],
                uptime: u.uptime
            })));
        } else {
            console.log('No active hotspot users found.');
        }

    } catch (err) {
        console.error('\n[FATAL] Test suite encountered an error:', err.message);
    } finally {
        console.log('\n=== Test Suite Completed ===');
    }
}

// Execute tests if run directly
if (typeof process !== 'undefined') {
    // Simple command-line run support
    runTests();
}
