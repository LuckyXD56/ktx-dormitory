import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";

type Channel = "telegram" | "line" | "email";

interface SendBody {
  channel: Channel;
  title: string;
  message: string;
  webhookUrl?: string;
  targetChatId?: string;
}

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "Supabase not configured" },
        { status: 500 }
      );
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role, is_active, full_name")
      .eq("id", user.id)
      .single();

    if (
      !profile ||
      !profile.is_active ||
      !["super_admin", "admin"].includes(profile.role)
    ) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = (await request.json()) as Partial<SendBody>;
    const channel = body.channel;
    const title = String(body.title ?? "KTX Notification").trim();
    const message = String(body.message ?? "").trim();

    if (!channel || !["telegram", "line", "email"].includes(channel)) {
      return NextResponse.json({ error: "Invalid channel" }, { status: 400 });
    }
    if (!message) {
      return NextResponse.json({ error: "Message is required" }, { status: 400 });
    }

    const fullText = `📢 ${title}\n\n${message}`;

    if (channel === "telegram") {
      const botToken = process.env.TELEGRAM_BOT_TOKEN;
      const chatId =
        String(body.targetChatId ?? "").trim() ||
        process.env.TELEGRAM_CHAT_ID ||
        "";
      if (!botToken || !chatId) {
        return NextResponse.json(
          {
            error:
              "Missing TELEGRAM_BOT_TOKEN or chat ID. Configure TELEGRAM_BOT_TOKEN in server env vars and enter Chat ID.",
          },
          { status: 400 }
        );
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
        return NextResponse.json(
          { error: `Telegram API error: ${errText}` },
          { status: 502 }
        );
      }
    } else if (channel === "line") {
      const lineToken = process.env.LINE_CHANNEL_ACCESS_TOKEN;
      const targetId = String(body.targetChatId ?? "").trim();
      const webhookUrl = String(body.webhookUrl ?? "").trim();

      if (webhookUrl) {
        const res = await fetch(webhookUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title, message, text: fullText }),
        });
        if (!res.ok) {
          return NextResponse.json(
            { error: `Webhook error: HTTP ${res.status}` },
            { status: 502 }
          );
        }
      } else if (lineToken && targetId) {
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
          return NextResponse.json(
            { error: `LINE API error: ${errText}` },
            { status: 502 }
          );
        }
      } else {
        return NextResponse.json(
          {
            error:
              "Provide a Webhook URL or set LINE_CHANNEL_ACCESS_TOKEN + Target ID.",
          },
          { status: 400 }
        );
      }
    } else if (channel === "email") {
      const resendKey = process.env.RESEND_API_KEY;
      const toEmail = String(body.targetChatId ?? "").trim();
      const fromEmail =
        process.env.NOTIFICATION_FROM_EMAIL || "onboarding@resend.dev";
      if (!resendKey || !toEmail) {
        return NextResponse.json(
          {
            error:
              "Missing RESEND_API_KEY or recipient email. Set RESEND_API_KEY in server env vars.",
          },
          { status: 400 }
        );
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
        return NextResponse.json(
          { error: `Email API error: ${errText}` },
          { status: 502 }
        );
      }
    }

    // Best-effort audit log
    await supabase.from("audit_logs").insert({
      actor_id: user.id,
      actor_name: profile.full_name,
      actor_role: profile.role,
      action: `send_${channel}`,
      entity_type: "notification",
      summary: `Sent ${channel} notification: ${title}`,
    });

    return NextResponse.json({ ok: true, channel });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal error" },
      { status: 500 }
    );
  }
}
