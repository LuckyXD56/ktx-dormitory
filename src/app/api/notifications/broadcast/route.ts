import { NextResponse } from "next/server";
import * as webpush from "web-push";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  dispatchExternalNotification,
  isWebPushConfigured,
  type DispatchResult,
  type NotificationChannel,
} from "@/lib/notifications";

interface BroadcastBody {
  announcementId?: string;
  title: string;
  content: string;
  targetScope?: "all" | "building" | "room";
  targetBuildingId?: string | null;
  targetRoomId?: string | null;
  scopeLabel?: string;
}

interface SubRow {
  id: string;
  user_id: string;
  room_id: string | null;
  building_id: string | null;
  endpoint: string;
  p256dh: string;
  auth: string;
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

    const body = (await request.json()) as Partial<BroadcastBody>;
    const title = String(body.title ?? "").trim();
    const content = String(body.content ?? "").trim();
    const targetScope = body.targetScope ?? "all";
    const targetBuildingId = body.targetBuildingId || null;
    const targetRoomId = body.targetRoomId || null;
    const scopeLabel = String(body.scopeLabel ?? "").trim();

    if (!title || !content) {
      return NextResponse.json(
        { error: "Title and content are required" },
        { status: 400 }
      );
    }

    const extMessage = scopeLabel ? `[${scopeLabel}]\n${content}` : content;

    // 1. Auto-dispatch to enabled external channels (Telegram / LINE / Email)
    const channelResults: DispatchResult[] = [];
    const { data: settingsRows } = await supabase
      .from("notification_settings")
      .select("channel, enabled, webhook_url, target_chat_id, notify_announcements")
      .eq("enabled", true)
      .eq("notify_announcements", true);

    if (settingsRows && settingsRows.length > 0) {
      const extTasks = settingsRows.map((row) =>
        dispatchExternalNotification({
          channel: row.channel as NotificationChannel,
          title,
          message: extMessage,
          webhookUrl: row.webhook_url || "",
          targetChatId: row.target_chat_id || "",
        }).catch((err: unknown): DispatchResult => ({
          ok: false,
          channel: row.channel as NotificationChannel,
          error: err instanceof Error ? err.message : "Dispatch failed",
        }))
      );
      channelResults.push(...(await Promise.all(extTasks)));
    }

    // 2. Send Web Push Notifications to matching subscribed devices
    const pushStats = {
      configured: isWebPushConfigured(),
      targeted: 0,
      sent: 0,
      failed: 0,
      removed: 0,
    };

    if (pushStats.configured) {
      const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!.trim();
      const priv = process.env.VAPID_PRIVATE_KEY!.trim();
      const subject =
        process.env.VAPID_SUBJECT?.trim() || "mailto:admin@ktx-dormitory.local";

      webpush.setVapidDetails(subject, pub, priv);

      const { data: rawSubs } = await supabase
        .from("push_subscriptions")
        .select("id, user_id, room_id, building_id, endpoint, p256dh, auth");

      let subs = (rawSubs as SubRow[] | null) ?? [];

      if (targetScope !== "all" && subs.length > 0) {
        const { data: staffRows } = await supabase
          .from("profiles")
          .select("id")
          .in("role", ["super_admin", "admin", "staff"])
          .eq("is_active", true);
        const staffIds = new Set((staffRows ?? []).map((s: { id: string }) => s.id));

        subs = subs.filter((s) => {
          if (staffIds.has(s.user_id)) return true;
          if (targetScope === "building" && targetBuildingId) {
            return s.building_id === targetBuildingId;
          }
          if (targetScope === "room" && targetRoomId) {
            return s.room_id === targetRoomId;
          }
          return false;
        });
      }

      pushStats.targeted = subs.length;

      const payload = JSON.stringify({
        title,
        body: content.length > 160 ? `${content.slice(0, 157)}...` : content,
        url: "/announcements",
        tag: body.announcementId
          ? `ktx-ann-${body.announcementId}`
          : `ktx-ann-${Date.now()}`,
      });

      const expiredIds: string[] = [];
      const batchSize = 10;
      for (let i = 0; i < subs.length; i += batchSize) {
        const chunk = subs.slice(i, i + batchSize);
        await Promise.all(
          chunk.map(async (sub) => {
            try {
              await webpush.sendNotification(
                {
                  endpoint: sub.endpoint,
                  keys: {
                    p256dh: sub.p256dh,
                    auth: sub.auth,
                  },
                },
                payload,
                { TTL: 86400 }
              );
              pushStats.sent += 1;
            } catch (err: unknown) {
              pushStats.failed += 1;
              const statusCode = (err as { statusCode?: number })?.statusCode;
              if (statusCode === 404 || statusCode === 410) {
                expiredIds.push(sub.id);
              }
            }
          })
        );
      }

      if (expiredIds.length > 0) {
        const { error: delErr } = await supabase
          .from("push_subscriptions")
          .delete()
          .in("id", expiredIds);
        if (!delErr) pushStats.removed = expiredIds.length;
      }
    }

    // Best-effort audit log
    const sentChannels = channelResults
      .filter((r) => r.ok)
      .map((r) => r.channel)
      .join(",");
    await supabase.from("audit_logs").insert({
      actor_id: user.id,
      actor_name: profile.full_name,
      actor_role: profile.role,
      action: "broadcast_announcement",
      entity_type: "announcement",
      entity_id: body.announcementId || null,
      summary: `Broadcast "${title}" (scope=${targetScope}, push=${pushStats.sent}/${pushStats.targeted}, channels=${sentChannels || "none"})`,
    });

    return NextResponse.json({
      ok: true,
      push: pushStats,
      channels: channelResults,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal error" },
      { status: 500 }
    );
  }
}
