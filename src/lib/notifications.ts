export type NotificationChannel = "telegram" | "line" | "email";

export interface DispatchResult {
  ok: boolean;
  channel: NotificationChannel;
  skipped?: boolean;
  error?: string;
}

export async function dispatchExternalNotification(params: {
  channel: NotificationChannel;
  title: string;
  message: string;
  webhookUrl?: string;
  targetChatId?: string;
}): Promise<DispatchResult> {
  const { channel, title, message } = params;
  const fullText = `📢 ${title}\n\n${message}`;

  if (channel === "telegram") {
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    const chatId =
      String(params.targetChatId ?? "").trim() ||
      process.env.TELEGRAM_CHAT_ID ||
      "";
    if (!botToken || !chatId) {
      return {
        ok: false,
        channel,
        skipped: true,
        error:
          "Missing TELEGRAM_BOT_TOKEN or chat ID. Configure TELEGRAM_BOT_TOKEN in server env vars and enter Chat ID.",
      };
    }
    const res = await fetch(
      `https://api.telegram.org/bot${botToken}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: chatId, text: fullText }),
      }
    );
    if (!res.ok) {
      const errText = await res.text();
      return { ok: false, channel, error: `Telegram API error: ${errText}` };
    }
    return { ok: true, channel };
  }

  if (channel === "line") {
    const lineToken = process.env.LINE_CHANNEL_ACCESS_TOKEN;
    const targetId = String(params.targetChatId ?? "").trim();
    const webhookUrl = String(params.webhookUrl ?? "").trim();

    if (webhookUrl) {
      const res = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, message, text: fullText }),
      });
      if (!res.ok) {
        return { ok: false, channel, error: `Webhook error: HTTP ${res.status}` };
      }
      return { ok: true, channel };
    }

    if (lineToken && targetId) {
      const res = await fetch("https://api.line.me/v2/bot/message/push", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${lineToken}`,
        },
        body: JSON.stringify({
          to: targetId,
          messages: [{ type: "text", text: fullText }],
        }),
      });
      if (!res.ok) {
        const errText = await res.text();
        return { ok: false, channel, error: `LINE API error: ${errText}` };
      }
      return { ok: true, channel };
    }

    return {
      ok: false,
      channel,
      skipped: true,
      error:
        "Provide a Webhook URL or set LINE_CHANNEL_ACCESS_TOKEN + Target ID.",
    };
  }

  // email (Resend)
  const resendKey = process.env.RESEND_API_KEY;
  const toEmail = String(params.targetChatId ?? "").trim();
  const fromEmail =
    process.env.NOTIFICATION_FROM_EMAIL || "onboarding@resend.dev";
  if (!resendKey || !toEmail) {
    return {
      ok: false,
      channel,
      skipped: true,
      error:
        "Missing RESEND_API_KEY or recipient email. Set RESEND_API_KEY in server env vars.",
    };
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${resendKey}`,
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [toEmail],
      subject: title,
      text: message,
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    return { ok: false, channel, error: `Email API error: ${errText}` };
  }
  return { ok: true, channel };
}

export function isWebPushConfigured(): boolean {
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() || "";
  const priv = process.env.VAPID_PRIVATE_KEY?.trim() || "";
  return Boolean(pub && priv);
}
