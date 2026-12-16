import { z } from "zod";
import { isDemoPhone } from "./otp";
import { demoModeEnabled, resendConfig } from "./config";

export interface DeliveryResult {
  provider: "resend" | "msg91" | "demo";
  delivery: "sent" | "demo_not_sent";
  providerMessageId?: string;
}

export interface EmailProvider {
  sendOtp(email: string, code: string, challengeId: string): Promise<DeliveryResult>;
}

export interface SmsProvider {
  sendOtp(phone: string, code: string, challengeId: string): Promise<DeliveryResult>;
}

function emailHtml(code: string): string {
  return `<!doctype html><html><body style="margin:0;background:#FAFAF7;color:#1A1A1A;font-family:Arial,sans-serif"><main style="max-width:560px;margin:32px auto;border:1px solid #D8DED9;padding:32px"><p style="color:#1F5F3F;font-weight:bold;letter-spacing:.08em">GRAMSETU · ଗ୍ରାମସେତୁ</p><h1>Your sign-in code · ଆପଣଙ୍କ ସାଇନ୍-ଇନ୍ କୋଡ୍</h1><p>Use this code within 10 minutes. · ଏହି କୋଡ୍ ୧୦ ମିନିଟ୍ ମଧ୍ୟରେ ବ୍ୟବହାର କରନ୍ତୁ।</p><p style="font-size:36px;letter-spacing:.25em;font-weight:bold;border:1px solid #1F5F3F;padding:16px;text-align:center">${code}</p><p>Do not share it with anyone. · ଏହାକୁ କାହା ସହିତ ସେୟାର୍ କରନ୍ତୁ ନାହିଁ।</p></main></body></html>`;
}

export class ResendEmailProvider implements EmailProvider {
  async sendOtp(email: string, code: string, challengeId: string): Promise<DeliveryResult> {
    const config = resendConfig();
    if (!config) throw new Error("EMAIL_NOT_CONFIGURED");
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(10_000),
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `gramsetu-otp-${challengeId}`,
      },
      body: JSON.stringify({
        from: config.from,
        to: [email],
        subject: "GramSetu sign-in code · ଗ୍ରାମସେତୁ ସାଇନ୍-ଇନ୍ କୋଡ୍",
        html: emailHtml(code),
        text: `Your GramSetu code is ${code}. It expires in 10 minutes. ଆପଣଙ୍କ ଗ୍ରାମସେତୁ କୋଡ୍ ${code} | ଏହା ୧୦ ମିନିଟ୍ ମଧ୍ୟରେ ବ୍ୟବହାର କରନ୍ତୁ।`,
      }),
    });
    const payload = z.object({ id: z.string().min(1) }).safeParse(await response.json().catch(() => null));
    if (!response.ok || !payload.success) throw new Error("EMAIL_PROVIDER_REJECTED");
    return { provider: "resend", delivery: "sent", providerMessageId: payload.data.id };
  }
}

export class DemoSmsProvider implements SmsProvider {
  async sendOtp(phone: string, code: string, challengeId: string): Promise<DeliveryResult> {
    void code;
    void challengeId;
    if (!demoModeEnabled() || !isDemoPhone(phone)) throw new Error("DEMO_SMS_NOT_ALLOWED");
    return { provider: "demo", delivery: "demo_not_sent" };
  }
}

export class Msg91SmsProvider implements SmsProvider {
  async sendOtp(phone: string, code: string, challengeId: string): Promise<DeliveryResult> {
    void challengeId;
    const authKey = process.env.MSG91_AUTH_KEY?.trim();
    const templateId = process.env.MSG91_TEMPLATE_ID?.trim();
    if (!authKey || !templateId) throw new Error("SMS_NOT_CONFIGURED");
    if (isDemoPhone(phone)) throw new Error("DEMO_NUMBERS_CANNOT_RECEIVE_LIVE_SMS");

    const query = new URLSearchParams({
      template_id: templateId,
      mobile: `91${phone}`,
      otp: code,
      otp_expiry: "10",
    });
    const response = await fetch(`https://control.msg91.com/api/v5/otp?${query}`, {
      method: "POST",
      signal: AbortSignal.timeout(10_000),
      headers: { authkey: authKey, "Content-Type": "application/json" },
      body: "{}",
    });
    const payload = z.record(z.string(), z.unknown()).parse(await response.json().catch(() => ({})));
    if (!response.ok || (typeof payload.type === "string" && payload.type !== "success")) {
      throw new Error("SMS_PROVIDER_REJECTED");
    }
    const providerMessageId = typeof payload.request_id === "string" ? payload.request_id : undefined;
    return { provider: "msg91", delivery: "sent", providerMessageId };
  }
}
