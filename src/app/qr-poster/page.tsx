"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  Download,
  MailCheck,
  Printer,
  QrCode,
  Share,
  Smartphone,
  UserPlus,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/PageHeader";
import { pickLang, useI18n } from "@/lib/i18n";
import { encodeQrMatrix } from "@/lib/qr";

const DEFAULT_BASE_URL = "https://ktx-dormitory.vercel.app";

function QrSvg({ value, size = 240 }: { value: string; size?: number }) {
  const matrix = useMemo(() => encodeQrMatrix(value), [value]);
  const n = matrix.length;
  const quiet = 2;
  const total = n + quiet * 2;

  return (
    <svg
      viewBox={`0 0 ${total} ${total}`}
      width={size}
      height={size}
      className="rounded-xl bg-white"
      role="img"
      aria-label={`QR code for ${value}`}
    >
      <rect width={total} height={total} fill="#ffffff" />
      {matrix.map((row, r) =>
        row.map((dark, c) =>
          dark ? (
            <rect
              key={`${r}-${c}`}
              x={c + quiet}
              y={r + quiet}
              width={1}
              height={1}
              fill="#0a3673"
            />
          ) : null
        )
      )}
    </svg>
  );
}

export default function QrPosterPage() {
  const { lang } = useI18n();
  const [baseUrl, setBaseUrl] = useState(DEFAULT_BASE_URL);
  const [targetPath, setTargetPath] = useState<"/login" | "/">("/login");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const origin = window.location.origin;
      if (origin && !origin.includes("localhost")) {
        setBaseUrl(origin);
      }
    }
  }, []);

  const fullUrl = `${baseUrl.replace(/\/+$/, "")}${targetPath}`;
  const matrix = useMemo(() => encodeQrMatrix(fullUrl), [fullUrl]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(fullUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadSvg = () => {
    const n = matrix.length;
    const quiet = 2;
    const total = n + quiet * 2;
    const rects: string[] = [];
    matrix.forEach((row, r) => {
      row.forEach((dark, c) => {
        if (dark) {
          rects.push(
            `<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1" fill="#0a3673"/>`
          );
        }
      });
    });
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="1024" height="1024"><rect width="${total}" height="${total}" fill="#ffffff"/>${rects.join("")}</svg>`;
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ktx-dormitory-qr-${targetPath === "/login" ? "signup" : "home"}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="no-print">
          <PageHeader
            title={pickLang(lang, {
              th: "โปสเตอร์ QR Code แจกนักศึกษา",
              vi: "Poster mã QR phát cho sinh viên",
              en: "Student QR Code Poster",
              zh: "学生扫码海报 (QR Code)",
              lo: "ໂປສເຕີ QR Code ແຈກນັກສຶກສາ",
            })}
            subtitle={pickLang(lang, {
              th: "พิมพ์ติดบอร์ดหอพักเพื่อให้นักศึกษาสแกนสมัครสมาชิกและติดตั้งแอปลงมือถือ",
              vi: "In dán bảng tin KTX để sinh viên quét mã đăng ký và cài ứng dụng",
              en: "Print and post on dormitory boards so students can scan, register, and install the app",
              zh: "打印张贴于宿舍公告栏，方便学生扫码注册与安装应用",
              lo: "ພິມຕິດບອດຫໍພັກເພື່ອໃຫ້ນັກສຶກສາສະແກນສະໝັກສະມາຊິກ ແລະ ຕິດຕັ້ງແອັບລົງມືຖື",
            })}
            icon={<QrCode className="h-5 w-5" />}
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" variant="outline" onClick={handleDownloadSvg}>
                  <Download className="h-4 w-4" />
                  SVG
                </Button>
                <Button type="button" onClick={() => window.print()}>
                  <Printer className="h-4 w-4" />
                  {pickLang(lang, {
                    th: "พิมพ์โปสเตอร์ A4",
                    vi: "In poster A4",
                    en: "Print A4 Poster",
                    zh: "打印 A4 海报",
                    lo: "ພິມໂປສເຕີ A4",
                  })}
                </Button>
              </div>
            }
          />
        </div>

        {/* Controls (Hidden on Print) */}
        <div className="no-print rounded-2xl border border-slate-200 bg-white p-4 flex flex-col md:flex-row md:items-center gap-3 shadow-2xs">
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 p-1 bg-slate-50 w-fit">
            <button
              type="button"
              onClick={() => setTargetPath("/login")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                targetPath === "/login"
                  ? "bg-navy-700 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {pickLang(lang, {
                th: "สมัคร / ล็อกอิน (/login)",
                vi: "Đăng ký / Đăng nhập",
                en: "Sign Up / Login",
                zh: "注册 / 登录",
                lo: "ສະໝັກ / ເຂົ້າສູ່ລະບົບ",
              })}
            </button>
            <button
              type="button"
              onClick={() => setTargetPath("/")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                targetPath === "/"
                  ? "bg-navy-700 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {pickLang(lang, {
                th: "หน้าหลัก (/)",
                vi: "Trang chủ (/)",
                en: "Home (/)",
                zh: "首页 (/)",
                lo: "ໜ້າຫຼັກ (/)",
              })}
            </button>
          </div>

          <div className="flex-1 flex items-center gap-2">
            <Input
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder={DEFAULT_BASE_URL}
              className="font-mono text-xs"
            />
            <Button type="button" variant="outline" size="sm" onClick={handleCopy}>
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "OK" : "Copy"}
            </Button>
          </div>
        </div>

        {/* Printable A4 Poster Card */}
        <div className="mx-auto max-w-[680px] rounded-3xl overflow-hidden border border-slate-200 bg-white shadow-lg print:shadow-none print:border-0 print:rounded-none print:max-w-none">
          {/* Top Royal Navy Banner */}
          <div className="relative bg-gradient-to-br from-[#0b3c7d] via-[#0d4b97] to-[#072652] px-8 py-8 text-center text-white border-b-[5px] border-amber-400">
            <div className="mx-auto mb-3 flex h-24 w-24 items-center justify-center rounded-full bg-white p-1 shadow-xl">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/icon-512.png"
                alt="KTX Dormitory UED"
                className="h-full w-full rounded-full object-contain"
              />
            </div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-amber-300">
              ĐẠI HỌC ĐÀ NẴNG · TRƯỜNG ĐẠI HỌC SƯ PHẠM
            </p>
            <h1 className="mt-1.5 text-2xl sm:text-3xl font-extrabold tracking-tight">
              {pickLang(lang, {
                th: "ระบบหอพักนักศึกษา (KTX)",
                vi: "HỆ THỐNG KÝ TÚC XÁ SINH VIÊN",
                en: "KTX DORMITORY STUDENT APP",
                zh: "学生宿舍智慧管理系统 (KTX)",
                lo: "ລະບົບຫໍພັກນັກສຶກສາ (KTX)",
              })}
            </h1>
            <p className="mt-1 text-sm text-blue-100/90">
              {pickLang(lang, {
                th: "สแกนเพื่อสมัครสมาชิก เชื่อมต่อห้องพัก และติดตั้งแอปลงมือถือ",
                vi: "Quét mã để đăng ký, liên kết phòng và cài đặt ứng dụng",
                en: "Scan to register, link your room, and install the app",
                zh: "扫码注册账号、绑定房间并安装到手机",
                lo: "ສະແກນເພື່ອສະໝັກສະມາຊິກ ເຊື່ອມຕໍ່ຫ້ອງພັກ ແລະ ຕິດຕັ້ງແອັບລົງມືຖື",
              })}
            </p>
          </div>

          {/* Center QR Code Section */}
          <div className="px-8 py-8 flex flex-col items-center gap-4">
            <div className="rounded-3xl border-[3px] border-[#0d4b97]/20 bg-white p-4 shadow-sm">
              <QrSvg value={fullUrl} size={260} />
            </div>
            <div className="rounded-full bg-slate-100 px-5 py-1.5 font-mono text-xs sm:text-sm font-semibold text-[#0a3673]">
              {fullUrl}
            </div>
          </div>

          {/* Step-by-Step Guide */}
          <div className="px-8 pb-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-center space-y-1.5">
                <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-xl bg-[#0d4b97] text-white">
                  <UserPlus className="h-4 w-4" />
                </div>
                <p className="text-xs font-bold text-[#0a3673]">
                  {pickLang(lang, {
                    th: "1. สมัครสมาชิก",
                    vi: "1. Đăng ký",
                    en: "1. Register",
                    zh: "1. 注册账号",
                    lo: "1. ສະໝັກສະມາຊິກ",
                  })}
                </p>
                <p className="text-[11px] text-slate-600 leading-snug">
                  {pickLang(lang, {
                    th: "กรอกชื่อ อีเมล รหัสผ่าน และรหัสนักศึกษา / พาสปอร์ต",
                    vi: "Nhập họ tên, email, mật khẩu và mã SV / hộ chiếu",
                    en: "Enter name, email, password, and Student ID / Passport",
                    zh: "填写姓名、邮箱、密码和学号 / 护照号",
                    lo: "ປ້ອນຊື່ ອີເມວ ລະຫັດຜ່ານ ແລະ ລະຫັດນັກສຶກສາ / ພາດສະປອດ",
                  })}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-center space-y-1.5">
                <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400 text-[#0a2f66]">
                  <MailCheck className="h-4 w-4" />
                </div>
                <p className="text-xs font-bold text-[#0a3673]">
                  {pickLang(lang, {
                    th: "2. ยืนยันอีเมล",
                    vi: "2. Xác nhận email",
                    en: "2. Confirm Email",
                    zh: "2. 邮箱验证",
                    lo: "2. ຢືນຢັນອີເມວ",
                  })}
                </p>
                <p className="text-[11px] text-slate-600 leading-snug">
                  {pickLang(lang, {
                    th: "กดลิงก์ยืนยันในอีเมล แล้วเข้าสู่ระบบดูห้องพักตัวเอง",
                    vi: "Nhấn liên kết trong email rồi đăng nhập xem phòng",
                    en: "Click the link in your email, then sign in to your room",
                    zh: "点击邮件中的验证链接后即可登录查看房间",
                    lo: "ກົດລິ້ງຢືນຢັນໃນອີເມວ ແລ້ວເຂົ້າສູ່ລະບົບເບິ່ງຫ້ອງພັກ",
                  })}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-center space-y-1.5">
                <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
                  <Smartphone className="h-4 w-4" />
                </div>
                <p className="text-xs font-bold text-[#0a3673]">
                  {pickLang(lang, {
                    th: "3. ติดตั้งเป็นแอป",
                    vi: "3. Cài đặt app",
                    en: "3. Install App",
                    zh: "3. 安装到手机",
                    lo: "3. ຕິດຕັ້ງເປັນແອັບ",
                  })}
                </p>
                <p className="text-[11px] text-slate-600 leading-snug">
                  {pickLang(lang, {
                    th: "iPhone: แชร์ → เพิ่มไปยังหน้าจอโฮม · Android: ติดตั้งแอป",
                    vi: "iPhone: Chia sẻ → Thêm vào MH chính · Android: Cài đặt",
                    en: "iPhone: Share → Add to Home Screen · Android: Install app",
                    zh: "iPhone：分享 → 添加到主屏幕 · Android：安装应用",
                    lo: "iPhone: ແຊຣ໌ → ເພີ່ມໃສ່ໜ້າຈໍຫຼັກ · Android: ຕິດຕັ້ງແອັບ",
                  })}
                </p>
              </div>
            </div>
          </div>

          {/* Footer Strip */}
          <div className="bg-slate-50 border-t border-slate-200 px-8 py-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <Share className="h-3.5 w-3.5 text-[#0d4b97]" />
              TH · VI · EN · ZH · LO
            </span>
            <span>
              {pickLang(lang, {
                th: "หากพบปัญหา กรุณาติดต่อสำนักงานหอพัก (Admin)",
                vi: "Nếu cần hỗ trợ, vui lòng liên hệ Ban quản lý KTX",
                en: "For help, please contact the Dormitory Office (Admin)",
                zh: "如需帮助，请联系宿舍管理处 (Admin)",
                lo: "ຫາກພົບບັນຫາ ກະລຸນາຕິດຕໍ່ຫ້ອງການຫໍພັກ (Admin)",
              })}
            </span>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
