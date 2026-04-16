/**
 * Test user credentials and roles
 */

export interface TestUser {
    username: string;
    password: string;
    role: 'admin' | 'user' | 'guest';
    email?: string;
    fullName?: string;
}

export const testUsers: Record<string, TestUser> = {
    admin: {
        username: process.env.TEST_ADMIN_USERNAME || 'admin',
        password: process.env.TEST_ADMIN_PASSWORD || 'admin123',
        role: 'admin',
        email: 'admin@example.com',
        fullName: 'System Administrator',
    },

    regularUser: {
        username: process.env.TEST_USER_USERNAME || 'testuser',
        password: process.env.TEST_USER_PASSWORD || 'test123',
        role: 'user',
        email: 'user@example.com',
        fullName: 'Test User',
    },

    guest: {
        username: process.env.TEST_GUEST_USERNAME || 'guest',
        password: process.env.TEST_GUEST_PASSWORD || 'guest123',
        role: 'guest',
        email: 'guest@example.com',
        fullName: 'Guest User',
    },
};

/**
 * Test RADIUS users
 */
export interface TestRADIUSUser {
    username: string;
    password: string;
    group?: string;
    attributes?: Record<string, string>;
}

export const testRADIUSUsers: TestRADIUSUser[] = [
    {
        username: process.env.NEXT_PUBLIC_RADIUS_TEST_USER || 'radiustest',
        password: process.env.NEXT_PUBLIC_RADIUS_TEST_PASSWORD || 'radius123',
        group: 'students',
        attributes: {
            'Session-Timeout': '3600',
            'Idle-Timeout': '600',
        },
    },
];

/**
 * Test voucher codes
 */
export const testVouchers = {
    valid: process.env.TEST_VOUCHER_CODE || 'TEST-VOUC-HER1',
    expired: 'EXPR-VOUC-HER1',
    used: 'USED-VOUC-HER1',
};

/**
 * Test NAS devices
 */
export interface TestNASDevice {
    name: string;
    ipAddress: string;
    secret: string;
    type: string;
}

export const testNASDevices: TestNASDevice[] = [
    {
        name: 'Test Switch 1',
        ipAddress: '192.168.1.10',
        secret: 'testing123',
        type: 'switch',
    },
];
