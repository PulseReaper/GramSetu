import { inject } from "vitest";

process.env.DATABASE_URL = inject("authTestDatabaseUrl");
process.env.APP_SECRET = "gramsetu-integration-test-secret-not-for-production-2027";
process.env.DEMO_MODE = "true";
process.env.NODE_ENV = "test";
delete process.env.RESEND_API_KEY;
delete process.env.EMAIL_FROM;
delete process.env.MSG91_AUTH_KEY;
delete process.env.MSG91_TEMPLATE_ID;
