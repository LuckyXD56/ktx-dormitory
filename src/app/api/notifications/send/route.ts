import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  dispatchExternalNotification,
  type NotificationChannel,
} from "@/lib/notifications";

interface SendBody {
  channel: NotificationChannel;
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

    const result = await dispatchExternalNotification({
      channel,
      title,
      message,
      webhookUrl: body.webhookUrl,
      targetChatId: body.targetChatId,
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error || "Failed to send notification" },
        { status: result.skipped ? 400 : 502 }
      );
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
