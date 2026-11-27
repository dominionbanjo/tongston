/**
 * Test environment. Runs before any application module is required, so the zod
 * config parses valid values instead of failing at import time.
 */
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/tworld-test-placeholder?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-0123456789abcdef0123456789';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-0123456789abcdef012345678';
process.env.ACCESS_TOKEN_TTL = '30m';
process.env.REFRESH_TOKEN_TTL = '7d';
process.env.RATE_LIMIT_ENABLED = 'false';
process.env.CORS_ORIGINS = 'http://localhost:5173';
process.env.AI_PROVIDER = 'mock';
process.env.STORAGE_DRIVER = 'mock';
process.env.DEMO_ADMIN_EMAIL = 'admin@tworld.test';
process.env.DEMO_ADMIN_PASSWORD = 'admin-pass-123';
process.env.DEMO_ADMIN_NAME = 'Ada';
process.env.DEMO_USER_EMAIL = 'tunde@tworld.test';
process.env.DEMO_USER_PASSWORD = 'tunde-pass-123';
process.env.DEMO_USER_NAME = 'Tunde';
