"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, BellRing, Loader2, Save, Send } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { pickLang, useI18n } from "@/lib/i18n";
import {
  listNotificationSettings,
  upsertNotificationSetting,
  writeAuditLog,
  type NotificationChannel,
  type NotificationSetting,
} from "@/services/priority3.service";

const DEFAULT_CHANNELS: NotificationSetting[] = [
  {
    channel: "telegram",
    enabled: false,
    webhook_url: "",
    target_chat_id: "",
    notify_announcements: true,
    notify_bills: true,
    notify_contract_expiry: true,
  },
  {
    channel: "line",
    enabled: false,
    webhook_url: "",
    target_chat_id: "",
    notify_announcements: true,
    notify_bills: true,
    notify_contract_expiry: true,
  },
  {
    channel: "email",
    enabled: false,
    webhook_url: "",
    target_chat_id: "",
    notify_announcements: true,
    notify_bills: true,
    notify_contract_expiry: true,
  },
];

export function NotificationChannelsCard() {
  const { lang, t } = useI18n();
  const { user, profile, role, isAdminOrAbove } = useAuth();
  const { showToast } = useToast();

  const [settings, setSettings] = useState<NotificationSetting[]>(DEFAULT_CHANNELS);
  const [missingTable, setMissingTable] = useState(false);
  const [saving, setSaving] = useState<NotificationChannel | null>(null);
  const [testing, setTesting] = useState<NotificationChannel | null>(null);

  const label = useCallback(
    (th: string, vi: string, en: string, zh = en, lo = th) =>
      pickLang(lang, { th, vi, en, zh, lo }),
    [lang]
  );

  useEffect(() => {
    if (!isAdminOrAbove) return;
    listNotificationSettings()
      .then((res) => {
        setMissingTable(res.missingTable);
        if (res.rows.length > 0) {
          setSettings(
            DEFAULT_CHANNELS.map(
              (def) => res.rows.find((r) => r.channel === def.channel) ?? def
            )
          );
        }
      })
      .catch(() => {});
  }, [isAdminOrAbove]);

  if (!isAdminOrAbove) return null;

  const updateChannel = (
    channel: NotificationChannel,
    patch: Partial<NotificationSetting>
  ) => {
    setSettings((prev) =>
      prev.map((item) => (item.channel === channel ? { ...item, ...patch } : item))
    );
  };

  const handleSave = async (item: NotificationSetting) => {
    setSaving(item.channel);
    try {
      await upsertNotificationSetting(item, user?.id ?? null);
      await writeAuditLog({
        actor_id: user?.id ?? null,
        actor_name: profile?.full_name ?? "",
        actor_role: role,
        action: "update_notification_settings",
        entity_type: "notification_settings",
        summary: `Updated ${item.channel} auto-notification settings (enabled=${item.enabled})`,
      });
      showToast(t.common.successSave, "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.common.errorGeneric, "error");
    } finally {
      setSaving(null);
    }
  };

  const handleTest = async (item: NotificationSetting) => {
    setTesting(item.channel);
    try {
      const res = await fetch("/api/notifications/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel: item.channel,
          title: "KTX Dormitory Test Alert",
          message: `Test notification from KTX Management (${new Date().toLocaleString()})`,
          webhookUrl: item.webhook_url,
          targetChatId: item.target_chat_id,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(json.error || "Failed to send test alert", "error");
        return;
      }
      showToast(
        label(
          `ส่งข้อความทดสอบผ่าน ${item.channel.toUpperCase()} สำเร็จ`,
          `Đã gửi thử nghiệm qua ${item.channel.toUpperCase()}`,
          `Test sent via ${item.channel.toUpperCase()}`,
          `已通过 ${item.channel.toUpperCase()} 发送测试消息`,
          `ສົ່ງຂໍ້ຄວາມທົດສອບຜ່ານ ${item.channel.toUpperCase()} ສຳເລັດ`
        ),
        "success"
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.common.errorGeneric, "error");
    } finally {
      setTesting(null);
    }
  };

  const channelMeta: Record<
    NotificationChannel,
    { title: string; targetLabel: string; placeholder: string; envHint: string }
  > = {
    telegram: {
      title: "Telegram Bot",
      targetLabel: "Chat ID",
      placeholder: "-1001234567890",
      envHint: "TELEGRAM_BOT_TOKEN",
    },
    line: {
      title: "LINE Messaging / Webhook",
      targetLabel: "Group / User ID",
      placeholder: "C1234567890abcdef...",
      envHint: "LINE_CHANNEL_ACCESS_TOKEN or Webhook URL",
    },
    email: {
      title: "Email (Resend)",
      targetLabel: "Recipient Email",
      placeholder: "dorm-admin@example.com",
      envHint: "RESEND_API_KEY",
    },
  };

  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <BellRing className="h-4 w-4 text-navy-600" />
          <h2 className="text-sm font-bold text-slate-900">
            {label(
              "แจ้งเตือนอัตโนมัติ (LINE / Telegram / Email)",
              "Thông báo tự động (LINE / Telegram / Email)",
              "Auto-Notifications (LINE / Telegram / Email)",
              "自动通知 (LINE / Telegram / Email)",
              "ແຈ້ງເຕືອນອັດຕະໂນມັດ (LINE / Telegram / Email)"
            )}
          </h2>
        </div>
        <Badge variant="navy">Admin</Badge>
      </div>

      <p className="text-xs text-slate-600 rounded-xl border border-blue-100 bg-blue-50/70 px-3.5 py-2.5">
        {label(
          "ช่องทางที่เปิดใช้และติ๊ก \"ประกาศข่าวสาร\" จะถูกส่งอัตโนมัติทันทีเมื่อ Admin โพสต์ประกาศใหม่ (พร้อม Web Push ไปยังมือถือ/คอมที่กด \"รับแจ้งเตือนประกาศ\")",
          "Các kênh đã bật và chọn \"Thông báo\" sẽ tự động gửi khi Admin đăng tin mới (kèm Web Push tới thiết bị đã bật thông báo).",
          "Enabled channels with Announcements checked auto-dispatch whenever an Admin posts a new announcement (along with Web Push to subscribed devices).",
          "已启用并勾选“公告”的渠道会在管理员发布新公告时自动发送（同时向已订阅设备推送 Web Push）。",
          "ຊ່ອງທາງທີ່ເປີດໃຊ້ ແລະ ຕິກ \"ປະກາດຂ່າວສານ\" ຈະສົ່ງອັດຕະໂນມັດທັນທີເມື່ອ Admin ໂພສປະກາດໃໝ່ (ພ້ອມ Web Push ໄປຫາມືຖື/ຄອມ)"
        )}
      </p>

      {missingTable && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 flex items-start gap-2.5 text-xs text-amber-900">
          <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
          <span>
            {label(
              "กรุณารัน supabase/migrations/20261231_priority3_features.sql เพื่อบันทึกการตั้งค่า",
              "Chạy supabase/migrations/20261231_priority3_features.sql để lưu cấu hình",
              "Run supabase/migrations/20261231_priority3_features.sql to persist settings",
              "运行 supabase/migrations/20261231_priority3_features.sql 以保存设置",
              "ກະລຸນາລັນ supabase/migrations/20261231_priority3_features.sql"
            )}
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4">
        {settings.map((item) => {
          const meta = channelMeta[item.channel];
          return (
            <div
              key={item.channel}
              className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-slate-900">{meta.title}</p>
                  <p className="text-[11px] text-slate-500">
                    Env: <code className="font-mono text-[10px]">{meta.envHint}</code>
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={item.enabled}
                    onChange={(e) =>
                      updateChannel(item.channel, { enabled: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  {item.enabled
                    ? label("เปิดใช้", "Bật", "Enabled", "已启用", "ເປີດໃຊ້")
                    : label("ปิด", "Tắt", "Disabled", "已关闭", "ປິດ")}
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    {meta.targetLabel}
                  </label>
                  <Input
                    value={item.target_chat_id}
                    onChange={(e) =>
                      updateChannel(item.channel, { target_chat_id: e.target.value })
                    }
                    placeholder={meta.placeholder}
                    className="bg-white"
                  />
                </div>
                {item.channel === "line" && (
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Webhook URL (Optional)
                    </label>
                    <Input
                      value={item.webhook_url}
                      onChange={(e) =>
                        updateChannel(item.channel, { webhook_url: e.target.value })
                      }
                      placeholder="https://..."
                      className="bg-white"
                    />
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-3 text-[11px] text-slate-600">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={item.notify_announcements}
                      onChange={(e) =>
                        updateChannel(item.channel, {
                          notify_announcements: e.target.checked,
                        })
                      }
                    />
                    {t.nav.announcements}
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={item.notify_bills}
                      onChange={(e) =>
                        updateChannel(item.channel, {
                          notify_bills: e.target.checked,
                        })
                      }
                    />
                    {t.nav.fees}
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={item.notify_contract_expiry}
                      onChange={(e) =>
                        updateChannel(item.channel, {
                          notify_contract_expiry: e.target.checked,
                        })
                      }
                    />
                    {label("สัญญาใกล้หมด", "Hết hạn HĐ", "Contract Expiry", "合同到期", "ສັນຍາໃກ້ໝົດ")}
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={testing === item.channel}
                    onClick={() => handleTest(item)}
                    className="gap-1.5 bg-white"
                  >
                    {testing === item.channel ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    {label("ทดสอบส่ง", "Gửi thử", "Test Send", "测试发送", "ທົດສອບສົ່ງ")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={missingTable || saving === item.channel}
                    onClick={() => handleSave(item)}
                    className="gap-1.5"
                  >
                    {saving === item.channel ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                    {t.common.save}
                  </Button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
