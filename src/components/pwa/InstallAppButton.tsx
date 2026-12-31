"use client";

import React, { useEffect, useState } from "react";
import { Download, Share, Smartphone, X } from "lucide-react";
import { pickLang, useI18n } from "@/lib/i18n";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface InstallAppButtonProps {
  className?: string;
  compact?: boolean;
}

export function InstallAppButton({ className = "", compact = false }: InstallAppButtonProps) {
  const { lang } = useI18n();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
    if (standalone) {
      setIsInstalled(true);
      return;
    }

    const ua = window.navigator.userAgent || "";
    setIsIOS(/iphone|ipad|ipod/i.test(ua) && !/crios|fxios/i.test(ua));

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setGuideOpen(false);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === "accepted") {
          setIsInstalled(true);
        }
        setDeferredPrompt(null);
        return;
      } catch {
        // Fallback to manual guide modal
      }
    }
    setGuideOpen(true);
  };

  const label = pickLang(lang, {
    th: "ติดตั้งแอป KTX ลงมือถือ",
    vi: "Cài đặt ứng dụng KTX",
    en: "Install KTX App",
    zh: "安装 KTX 应用",
    lo: "ຕິດຕັ້ງແອັບ KTX ລົງມືຖື",
  });

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          className ||
          `inline-flex items-center justify-center gap-1.5 rounded-full border border-[#0d4b97]/20 bg-[#0d4b97]/5 font-semibold text-[#0d4b97] hover:bg-[#0d4b97]/10 active:scale-[0.98] transition-all ${
            compact ? "px-3 py-1.5 text-[11px]" : "px-3.5 py-2 text-xs"
          }`
        }
      >
        <Download className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} />
        <span>{label}</span>
      </button>

      {guideOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          onClick={() => setGuideOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4 text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/icon-maskable-192.png"
                  alt="KTX App"
                  className="h-11 w-11 rounded-xl shadow-xs ring-1 ring-slate-200"
                />
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{label}</h3>
                  <p className="text-[11px] text-slate-500">
                    KTX Dormitory UED · {isIOS ? "iPhone / iPad" : "Android / Desktop"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label="Close"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-700">
              <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-3 space-y-1.5">
                <p className="font-bold text-[#0a3673] inline-flex items-center gap-1.5">
                  <Share className="h-3.5 w-3.5" />
                  iPhone / iPad (Safari)
                </p>
                <ol className="list-decimal list-inside space-y-1 text-[11px] text-slate-600 leading-relaxed">
                  <li>
                    {pickLang(lang, {
                      th: "เปิดเว็บนี้ใน Safari",
                      vi: "Mở trang này bằng Safari",
                      en: "Open this site in Safari",
                      zh: "在 Safari 中打开本网站",
                      lo: "ເປີດເວັບນີ້ໃນ Safari",
                    })}
                  </li>
                  <li>
                    {pickLang(lang, {
                      th: "แตะปุ่ม แชร์ (Share) ด้านล่าง",
                      vi: "Nhấn nút Chia sẻ (Share) ở phía dưới",
                      en: "Tap the Share button at the bottom",
                      zh: "点击底部的分享 (Share) 按钮",
                      lo: "ແຕະປຸ່ມ ແຊຣ໌ (Share) ດ້ານລຸ່ມ",
                    })}
                  </li>
                  <li>
                    {pickLang(lang, {
                      th: 'เลือก "เพิ่มไปยังหน้าจอโฮม" (Add to Home Screen)',
                      vi: 'Chọn "Thêm vào MH chính" (Add to Home Screen)',
                      en: 'Select "Add to Home Screen"',
                      zh: '选择“添加到主屏幕” (Add to Home Screen)',
                      lo: 'ເລືອກ "ເພີ່ມໃສ່ໜ້າຈໍຫຼັກ" (Add to Home Screen)',
                    })}
                  </li>
                </ol>
              </div>

              <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-3 space-y-1.5">
                <p className="font-bold text-emerald-900 inline-flex items-center gap-1.5">
                  <Smartphone className="h-3.5 w-3.5" />
                  Android (Chrome)
                </p>
                <ol className="list-decimal list-inside space-y-1 text-[11px] text-slate-600 leading-relaxed">
                  <li>
                    {pickLang(lang, {
                      th: "แตะจุด 3 จุด (⋮) มุมขวาบนของ Chrome",
                      vi: "Nhấn dấu 3 chấm (⋮) góc trên bên phải Chrome",
                      en: "Tap the 3-dot menu (⋮) in the top right of Chrome",
                      zh: "点击 Chrome 右上角的三个点 (⋮)",
                      lo: "ແຕະຈຸດ 3 ຈຸດ (⋮) ມຸມຂວາເທິງຂອງ Chrome",
                    })}
                  </li>
                  <li>
                    {pickLang(lang, {
                      th: 'เลือก "ติดตั้งแอป" หรือ "เพิ่มลงหน้าจอหลัก"',
                      vi: 'Chọn "Cài đặt ứng dụng" hoặc "Thêm vào màn hình chính"',
                      en: 'Tap "Install app" or "Add to Home screen"',
                      zh: '选择“安装应用”或“添加到主屏幕”',
                      lo: 'ເລືອກ "ຕິດຕັ້ງແອັບ" ຫຼື "ເພີ່ມລົງໜ້າຈໍຫຼັກ"',
                    })}
                  </li>
                </ol>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setGuideOpen(false)}
              className="h-9 w-full rounded-xl bg-[#0d509e] text-xs font-semibold text-white hover:bg-[#0a4182] transition-colors"
            >
              {pickLang(lang, {
                th: "เข้าใจแล้ว",
                vi: "Đã hiểu",
                en: "Got it",
                zh: "知道了",
                lo: "ເຂົ້າໃຈແລ້ວ",
              })}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
