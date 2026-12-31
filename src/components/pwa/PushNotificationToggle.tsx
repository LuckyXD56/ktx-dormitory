"use client";

import React, { useEffect, useState } from "react";
import { Bell, BellOff, BellRing, Loader2 } from "lucide-react";
import { useToast } from "@/components/providers/ToastProvider";
import { pickLang, useI18n } from "@/lib/i18n";

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

interface PushNotificationToggleProps {
  compact?: boolean;
  className?: string;
}

export function PushNotificationToggle({
  compact = false,
  className = "",
}: PushNotificationToggleProps) {
  const { lang } = useI18n();
  const { showToast } = useToast();

  const [supported, setSupported] = useState(false);
  const [configured, setConfigured] = useState(false);
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const isSupported =
      "serviceWorker" in navigator &&
      "PushManager" in window &&
      "Notification" in window;
    setSupported(isSupported);
    if (!isSupported) {
      setReady(true);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/push/subscribe");
        const json = (await res.json()) as {
          configured?: boolean;
          publicKey?: string | null;
        };
        if (cancelled) return;
        setConfigured(Boolean(json.configured));
        setPublicKey(json.publicKey ?? null);

        const reg = await navigator.serviceWorker.ready;
        const existing = await reg.pushManager.getSubscription();
        if (!cancelled) {
          setSubscribed(Boolean(existing));
        }
      } catch {
        // ignore network errors silently
      } finally {
        if (!cancelled) setReady(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  if (!ready || !supported || !configured || !publicKey) {
    return null;
  }

  const handleToggle = async () => {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready;

      if (subscribed) {
        const existing = await reg.pushManager.getSubscription();
        if (existing) {
          const endpoint = existing.endpoint;
          await existing.unsubscribe();
          await fetch("/api/push/subscribe", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ endpoint }),
          });
        }
        setSubscribed(false);
        showToast(
          pickLang(lang, {
            th: "ปิดการแจ้งเตือนบนอุปกรณ์นี้แล้ว",
            vi: "Đã tắt thông báo trên thiết bị này",
            en: "Push notifications disabled on this device",
            zh: "已关闭此设备的推送通知",
            lo: "ປິດການແຈ້ງເຕືອນໃນອຸປະກອນນີ້ແລ້ວ",
          }),
          "info"
        );
        return;
      }

      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        showToast(
          pickLang(lang, {
            th: "กรุณากดอนุญาตการแจ้งเตือนในการตั้งค่าเบราว์เซอร์ (สำหรับ iPhone ต้องเพิ่มลงหน้าจอโฮมก่อน)",
            vi: "Vui lòng cho phép thông báo trong trình duyệt (trên iPhone cần Thêm vào MH chính trước).",
            en: "Please allow notifications in browser settings (iPhone requires Add to Home Screen first).",
            zh: "请在浏览器设置中允许通知（iPhone 需先添加到主屏幕）。",
            lo: "ກະລຸນາກົດອະນຸຍາດການແຈ້ງເຕືອນໃນບຣາວເຊີ (ສຳລັບ iPhone ຕ້ອງເພີ່ມລົງໜ້າຈໍຫຼັກກ່ອນ)",
          }),
          "error"
        );
        return;
      }

      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });

      const subJson = sub.toJSON();
      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: subJson.endpoint,
          keys: subJson.keys,
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || "Failed to save subscription");
      }

      setSubscribed(true);
      showToast(
        pickLang(lang, {
          th: "เปิดการแจ้งเตือนเรียบร้อย! คุณจะได้รับแจ้งเตือนทันทีเมื่อมีประกาศใหม่",
          vi: "Đã bật thông báo! Bạn sẽ nhận thông báo ngay khi có tin mới.",
          en: "Notifications enabled! You will be alerted when new announcements are posted.",
          zh: "推送通知已开启！有新公告时将立即提醒您。",
          lo: "ເປີດການແຈ້ງເຕືອນຮຽບຮ້ອຍ! ທ່ານຈະໄດ້ຮັບແຈ້ງເຕືອນທັນທີເມື່ອມີປະກາດໃໝ່",
        }),
        "success"
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Push error", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      disabled={busy}
      onClick={handleToggle}
      className={
        className ||
        `inline-flex items-center justify-center gap-1.5 rounded-full border font-semibold transition-all active:scale-[0.98] disabled:opacity-60 ${
          compact ? "px-3 py-1.5 text-[11px]" : "px-3.5 py-2 text-xs"
        } ${
          subscribed
            ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
            : "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
        }`
      }
    >
      {busy ? (
        <Loader2 className={compact ? "h-3.5 w-3.5 animate-spin" : "h-4 w-4 animate-spin"} />
      ) : subscribed ? (
        <BellRing className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} />
      ) : (
        <Bell className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} />
      )}
      <span>
        {subscribed
          ? pickLang(lang, {
              th: "เปิดแจ้งเตือนแล้ว",
              vi: "Đã bật thông báo",
              en: "Alerts On",
              zh: "通知已开启",
              lo: "ເປີດແຈ້ງເຕືອນແລ້ວ",
            })
          : pickLang(lang, {
              th: "รับแจ้งเตือนประกาศ",
              vi: "Bật thông báo",
              en: "Enable Alerts",
              zh: "开启公告提醒",
              lo: "ຮັບແຈ້ງເຕືອນປະກາດ",
            })}
      </span>
      {subscribed && !compact && <BellOff className="h-3.5 w-3.5 opacity-60 ml-0.5" />}
    </button>
  );
}
