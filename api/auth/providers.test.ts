import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DemoSmsProvider, Msg91SmsProvider, ResendEmailProvider } from "./providers";
import { demoModeEnabled } from "./config";

const keys = ["RESEND_API_KEY", "EMAIL_FROM", "MSG91_AUTH_KEY", "MSG91_TEMPLATE_ID", "DEMO_MODE"] as const;
const original = new Map<string, string | undefined>();

beforeEach(() => {
  for (const key of keys) {
    original.set(key, process.env[key]);
    delete process.env[key];
  }
});

afterEach(() => {
  vi.unstubAllGlobals();
  for (const key of keys) {
    const value = original.get(key);
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  original.clear();
});

describe("delivery providers", () => {
  it("keeps demo credentials disabled unless explicitly enabled", () => {
    expect(demoModeEnabled()).toBe(false);
    process.env.DEMO_MODE = "false";
    expect(demoModeEnabled()).toBe(false);
    process.env.DEMO_MODE = "true";
    expect(demoModeEnabled()).toBe(true);
  });

  it("sends bilingual email through Resend only when configured", async () => {
    process.env.RESEND_API_KEY = "re_test_key";
    process.env.EMAIL_FROM = "GramSetu <login@example.org>";
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: "email-1" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await new ResendEmailProvider().sendOtp("person@example.org", "123456", "challenge-1");
    expect(result).toEqual({ provider: "resend", delivery: "sent", providerMessageId: "email-1" });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.headers).toMatchObject({ Authorization: "Bearer re_test_key", "Idempotency-Key": "gramsetu-otp-challenge-1" });
    const body = JSON.parse(String(init.body));
    expect(body.html).toContain("123456");
    expect(body.html).toContain("ଗ୍ରାମସେତୁ");
  });

  it("fails closed when email is unconfigured or rejected", async () => {
    await expect(new ResendEmailProvider().sendOtp("person@example.org", "123456", "challenge-1")).rejects.toThrow("EMAIL_NOT_CONFIGURED");
    process.env.RESEND_API_KEY = "re_test_key";
    process.env.EMAIL_FROM = "GramSetu <login@example.org>";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 403 })));
    await expect(new ResendEmailProvider().sendOtp("person@example.org", "123456", "challenge-1")).rejects.toThrow("EMAIL_PROVIDER_REJECTED");
  });

  it("labels demo SMS as not sent", async () => {
    process.env.DEMO_MODE = "true";
    await expect(new DemoSmsProvider().sendOtp("9000000001", "246810", "challenge-1")).resolves.toEqual({ provider: "demo", delivery: "demo_not_sent" });
    await expect(new DemoSmsProvider().sendOtp("9876543210", "123456", "challenge-1")).rejects.toThrow("DEMO_SMS_NOT_ALLOWED");
  });

  it("uses server-side MSG91 credentials for real SMS", async () => {
    process.env.MSG91_AUTH_KEY = "msg91-test-key";
    process.env.MSG91_TEMPLATE_ID = "template-1";
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ type: "success", request_id: "sms-1" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await new Msg91SmsProvider().sendOtp("9876543210", "123456", "challenge-1");
    expect(result).toEqual({ provider: "msg91", delivery: "sent", providerMessageId: "sms-1" });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("mobile=919876543210");
    expect(url).toContain("otp=123456");
    expect(init.headers).toMatchObject({ authkey: "msg91-test-key" });
    await expect(new Msg91SmsProvider().sendOtp("9000000001", "246810", "challenge-1")).rejects.toThrow("DEMO_NUMBERS_CANNOT_RECEIVE_LIVE_SMS");
  });
});
