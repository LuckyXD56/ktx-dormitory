"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Copy,
  Download,
  Loader2,
  QrCode,
  RefreshCw,
  ScanLine,
  Search,
  UserCheck,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/providers/ToastProvider";
import { pickLang, useI18n } from "@/lib/i18n";
import { createAttendanceLog } from "@/services";
import type { AttendanceLogType, Building, Member } from "@/types/database";

// ---------------------------------------------------------------------------
// Minimal dependency-free QR Code (EC Level L, Versions 1-5, Byte mode)
// ---------------------------------------------------------------------------

const QR_VERSIONS = [
  { version: 1, size: 21, dataBytes: 19, ecBytes: 7, align: [] as number[] },
  { version: 2, size: 25, dataBytes: 34, ecBytes: 10, align: [6, 18] },
  { version: 3, size: 29, dataBytes: 55, ecBytes: 15, align: [6, 22] },
  { version: 4, size: 33, dataBytes: 80, ecBytes: 20, align: [6, 26] },
  { version: 5, size: 37, dataBytes: 108, ecBytes: 26, align: [6, 30] },
] as const;

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsComputeEc(data: Uint8Array, ecCount: number): Uint8Array {
  let gen = [1];
  for (let i = 0; i < ecCount; i++) {
    const next = new Array<number>(gen.length + 1).fill(0);
    for (let j = 0; j < gen.length; j++) {
      next[j] ^= gen[j];
      next[j + 1] ^= gfMul(gen[j], GF_EXP[i]);
    }
    gen = next;
  }
  const rem = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecCount - 1] = 0;
    for (let j = 0; j < ecCount; j++) {
      rem[j] ^= gfMul(gen[j + 1], factor);
    }
  }
  return rem;
}

function encodeQrMatrix(text: string): boolean[][] {
  const utf8 = new TextEncoder().encode(text);
  // Fit into Version 1..5 (EC Level L, max 106 UTF-8 bytes)
  const payload = utf8.length > 106 ? utf8.slice(0, 106) : utf8;
  const spec =
    QR_VERSIONS.find((v) => payload.length + 2 <= v.dataBytes) ??
    QR_VERSIONS[QR_VERSIONS.length - 1];

  // Build bit stream: Byte mode (0100) + 8-bit length + bytes + terminator
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >> i) & 1);
    }
  };

  pushBits(0b0100, 4);
  pushBits(payload.length, 8);
  for (let i = 0; i < payload.length; i++) {
    pushBits(payload[i], 8);
  }
  const maxDataBits = spec.dataBytes * 8;
  const termLen = Math.min(4, maxDataBits - bits.length);
  pushBits(0, termLen);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataBytes = new Uint8Array(spec.dataBytes);
  for (let i = 0; i < bits.length / 8; i++) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i * 8 + j];
    dataBytes[i] = b;
  }
  const padBytes = [0xec, 0x11];
  for (let i = bits.length / 8, p = 0; i < spec.dataBytes; i++, p++) {
    dataBytes[i] = padBytes[p % 2];
  }

  const ecBytes = rsComputeEc(dataBytes, spec.ecBytes);
  const allBytes = new Uint8Array(dataBytes.length + ecBytes.length);
  allBytes.set(dataBytes, 0);
  allBytes.set(ecBytes, dataBytes.length);

  const n = spec.size;
  const matrix: number[][] = Array.from({ length: n }, () =>
    new Array<number>(n).fill(-1)
  );
  const isFunc: boolean[][] = Array.from({ length: n }, () =>
    new Array<boolean>(n).fill(false)
  );

  const setModule = (r: number, c: number, dark: boolean, fn = true) => {
    if (r < 0 || r >= n || c < 0 || c >= n) return;
    matrix[r][c] = dark ? 1 : 0;
    if (fn) isFunc[r][c] = true;
  };

  const drawFinder = (top: number, left: number) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = top + r;
        const cc = left + c;
        if (rr < 0 || rr >= n || cc < 0 || cc >= n) continue;
        const inBorder = r === -1 || r === 7 || c === -1 || c === 7;
        const dark =
          !inBorder &&
          (r === 0 ||
            r === 6 ||
            c === 0 ||
            c === 6 ||
            (r >= 2 && r <= 4 && c >= 2 && c <= 4));
        setModule(rr, cc, dark, true);
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, n - 7);
  drawFinder(n - 7, 0);

  // Timing patterns
  for (let i = 8; i < n - 8; i++) {
    if (!isFunc[6][i]) setModule(6, i, i % 2 === 0, true);
    if (!isFunc[i][6]) setModule(i, 6, i % 2 === 0, true);
  }

  // Alignment patterns
  for (const ar of spec.align) {
    for (const ac of spec.align) {
      if (isFunc[ar][ac]) continue;
      for (let r = -2; r <= 2; r++) {
        for (let c = -2; c <= 2; c++) {
          const dark =
            Math.abs(r) === 2 || Math.abs(c) === 2 || (r === 0 && c === 0);
          setModule(ar + r, ac + c, dark, true);
        }
      }
    }
  }

  // Reserve format info + dark module
  for (let i = 0; i <= 8; i++) {
    if (!isFunc[8][i]) isFunc[8][i] = true;
    if (!isFunc[i][8]) isFunc[i][8] = true;
  }
  for (let i = n - 8; i < n; i++) {
    isFunc[8][i] = true;
    isFunc[i][8] = true;
  }
  setModule(n - 8, 8, true, true);

  // Place data bits in zigzag
  let bitIdx = 0;
  const totalBits = allBytes.length * 8;
  let upward = true;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < n; step++) {
      const r = upward ? n - 1 - step : step;
      for (let dx = 0; dx < 2; dx++) {
        const c = right - dx;
        if (isFunc[r][c]) continue;
        let bit = 0;
        if (bitIdx < totalBits) {
          bit = (allBytes[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
          bitIdx++;
        }
        // Apply mask 0: (r + c) % 2 === 0
        const masked = (r + c) % 2 === 0 ? bit ^ 1 : bit;
        matrix[r][c] = masked;
      }
    }
    upward = !upward;
  }

  // Format info for EC Level L (01) + Mask 0 (000) => 5-bit 01000
  const fmtData = 0b01000;
  let rem = fmtData << 10;
  for (let i = 14; i >= 10; i--) {
    if ((rem >> i) & 1) rem ^= 0x537 << (i - 10);
  }
  const fmtBits = ((fmtData << 10) | rem) ^ 0x5412;

  for (let i = 0; i <= 5; i++) setModule(8, i, ((fmtBits >> i) & 1) === 1);
  setModule(8, 7, ((fmtBits >> 6) & 1) === 1);
  setModule(8, 8, ((fmtBits >> 7) & 1) === 1);
  setModule(7, 8, ((fmtBits >> 8) & 1) === 1);
  for (let i = 9; i < 15; i++) {
    setModule(14 - i, 8, ((fmtBits >> i) & 1) === 1);
  }
  for (let i = 0; i < 8; i++) {
    setModule(8, n - 1 - i, ((fmtBits >> i) & 1) === 1);
  }
  for (let i = 8; i < 15; i++) {
    setModule(n - 15 + i, 8, ((fmtBits >> i) & 1) === 1);
  }

  return matrix.map((row) => row.map((cell) => cell === 1));
}

function generateSessionToken(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `DORM-${y}${m}${d}-${rand}`;
}

interface QrCheckInModalProps {
  open: boolean;
  onClose: () => void;
  members: Member[];
  buildings: Building[];
  currentUserId: string | null;
  onRecorded: () => Promise<void> | void;
}

export function QrCheckInModal({
  open,
  onClose,
  members,
  buildings,
  currentUserId,
  onRecorded,
}: QrCheckInModalProps) {
  const { t, lang } = useI18n();
  const { showToast } = useToast();

  const [tab, setTab] = useState<"generate" | "scan">("generate");
  const [qrMode, setQrMode] = useState<"session" | "member">("session");
  const [token, setToken] = useState<string>(() => generateSessionToken());
  const [genType, setGenType] = useState<AttendanceLogType>("check_in");
  const [genBuildingId, setGenBuildingId] = useState<string>("all");
  const [genMemberId, setGenMemberId] = useState<string>("");

  // Scan / verify state
  const [scanInput, setScanInput] = useState<string>("");
  const [scanSearch, setScanSearch] = useState<string>("");
  const [scanMemberId, setScanMemberId] = useState<string>("");
  const [scanType, setScanType] = useState<AttendanceLogType>("check_in");
  const [recording, setRecording] = useState<boolean>(false);
  const [recentScans, setRecentScans] = useState<
    Array<{ id: string; memberName: string; studentCode: string; type: AttendanceLogType; time: string }>
  >([]);

  useEffect(() => {
    if (!open) return;
    if (!genMemberId && members.length > 0) {
      setGenMemberId(members[0].id);
    }
    if (!scanMemberId && members.length > 0) {
      setScanMemberId(members[0].id);
    }
  }, [open, members, genMemberId, scanMemberId]);

  const selectedGenMember = useMemo(
    () => members.find((m) => m.id === genMemberId) ?? null,
    [members, genMemberId]
  );

  const qrPayload = useMemo(() => {
    if (qrMode === "member" && selectedGenMember) {
      return `DORM-QR|${selectedGenMember.student_code}|${genType}|${token}`;
    }
    const bCode =
      genBuildingId === "all"
        ? "ALL"
        : buildings.find((b) => b.id === genBuildingId)?.code ?? "ALL";
    return `DORM-SESSION|${token}|${genType}|${bCode}`;
  }, [qrMode, selectedGenMember, genType, token, genBuildingId, buildings]);

  const qrMatrix = useMemo(() => encodeQrMatrix(qrPayload), [qrPayload]);

  const filteredScanMembers = useMemo(() => {
    const q = scanSearch.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.full_name.toLowerCase().includes(q) ||
        m.student_code.toLowerCase().includes(q) ||
        (m.room?.room_number ?? "").toLowerCase().includes(q)
    );
  }, [members, scanSearch]);

  const handleCopyPayload = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(qrPayload);
      showToast(
        pickLang(lang, {
          th: "คัดลอกรหัส QR แล้ว",
          vi: "Đã sao chép mã QR",
          en: "QR payload copied",
          zh: "已复制二维码内容",
          lo: "ສຳເນົາລະຫັດ QR ແລ້ວ",
        }),
        "success"
      );
    } catch {
      showToast(t.common.errorGeneric, "error");
    }
  }, [qrPayload, lang, showToast, t.common.errorGeneric]);

  const handleDownloadSvg = useCallback(() => {
    const n = qrMatrix.length;
    const quiet = 4;
    const scale = 8;
    const dim = (n + quiet * 2) * scale;
    const rects: string[] = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (qrMatrix[r][c]) {
          rects.push(
            `<rect x="${(c + quiet) * scale}" y="${(r + quiet) * scale}" width="${scale}" height="${scale}" fill="#0f172a"/>`
          );
        }
      }
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${dim}" height="${dim}" viewBox="0 0 ${dim} ${dim}"><rect width="${dim}" height="${dim}" fill="#ffffff"/>${rects.join("")}</svg>`;
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${token}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  }, [qrMatrix, token]);

  // Parse scanned token/code and auto-match member if present
  const handleScanInputChange = (val: string) => {
    setScanInput(val);
    const trimmed = val.trim();
    if (!trimmed) return;
    if (trimmed.startsWith("DORM-QR|")) {
      const parts = trimmed.split("|");
      const code = parts[1];
      const type = parts[2] as AttendanceLogType | undefined;
      const matched = members.find(
        (m) => m.student_code.toLowerCase() === code?.toLowerCase()
      );
      if (matched) setScanMemberId(matched.id);
      if (
        type === "check_in" ||
        type === "check_out" ||
        type === "late" ||
        type === "absent"
      ) {
        setScanType(type);
      }
    } else if (trimmed.startsWith("DORM-SESSION|")) {
      const parts = trimmed.split("|");
      const type = parts[2] as AttendanceLogType | undefined;
      if (
        type === "check_in" ||
        type === "check_out" ||
        type === "late" ||
        type === "absent"
      ) {
        setScanType(type);
      }
    } else {
      const matched = members.find(
        (m) => m.student_code.toLowerCase() === trimmed.toLowerCase()
      );
      if (matched) setScanMemberId(matched.id);
    }
  };

  const handleRecordQrCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scanMemberId || !currentUserId) return;
    const member = members.find((m) => m.id === scanMemberId);
    if (!member) return;

    setRecording(true);
    try {
      const notePrefix = pickLang(lang, {
        th: "เช็กชื่อผ่าน QR",
        vi: "Điểm danh qua QR",
        en: "QR check-in",
        zh: "QR 扫码签到",
        lo: "ເຊັກຊື່ຜ່ານ QR",
      });
      const noteDetail = scanInput.trim() || token;
      await createAttendanceLog({
        member_id: member.id,
        log_type: scanType,
        recorded_at: new Date().toISOString(),
        is_late: scanType === "late" || scanType === "absent",
        notes: `${notePrefix} (${noteDetail})`,
        recorded_by: currentUserId,
      });

      setRecentScans((prev) => [
        {
          id: `${Date.now()}`,
          memberName: member.full_name,
          studentCode: member.student_code,
          type: scanType,
          time: new Date().toLocaleTimeString(),
        },
        ...prev.slice(0, 4),
      ]);
      showToast(t.common.successSave, "success");
      await onRecorded();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : t.common.errorGeneric,
        "error"
      );
    } finally {
      setRecording(false);
    }
  };

  const modalTitle = pickLang(lang, {
    th: "เช็กชื่อด้วย QR Code",
    vi: "Điểm danh bằng mã QR",
    en: "QR Code Attendance Check-In",
    zh: "二维码考勤签到",
    lo: "ເຊັກຊື່ດ້ວຍ QR Code",
  });

  const modalSubtitle = pickLang(lang, {
    th: "สร้างรหัส QR ประจำวันหรือรายบุคคล และบันทึกการเข้า-ออกทันที",
    vi: "Tạo mã QR theo phiên hoặc cá nhân và ghi nhận điểm danh tức thì",
    en: "Generate session or resident QR codes and record check-ins instantly",
    zh: "生成每日或个人二维码并即时记录出入考勤",
    lo: "ສ້າງລະຫັດ QR ປະຈຳວັນ ຫຼື ລາຍບຸກຄົນ ແລະ ບັນທຶກການເຂົ້າ-ອອກທັນທີ",
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={modalTitle}
      subtitle={modalSubtitle}
      maxWidth="lg"
    >
      <div className="space-y-4">
        {/* Tabs */}
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setTab("generate")}
            className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-all ${
              tab === "generate"
                ? "bg-white text-navy-700 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <QrCode className="h-4 w-4" />
            {pickLang(lang, {
              th: "สร้าง QR Code",
              vi: "Tạo mã QR",
              en: "Generate QR",
              zh: "生成二维码",
              lo: "ສ້າງ QR Code",
            })}
          </button>
          <button
            type="button"
            onClick={() => setTab("scan")}
            className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-all ${
              tab === "scan"
                ? "bg-white text-navy-700 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <ScanLine className="h-4 w-4" />
            {pickLang(lang, {
              th: "สแกน / บันทึกเช็กชื่อ",
              vi: "Quét / Ghi nhận",
              en: "Scan / Record",
              zh: "扫码 / 登记",
              lo: "ສະແກນ / ບັນທຶກ",
            })}
          </button>
        </div>

        {tab === "generate" ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
            {/* Controls */}
            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {pickLang(lang, {
                    th: "ประเภท QR",
                    vi: "Loại mã QR",
                    en: "QR Mode",
                    zh: "二维码类型",
                    lo: "ປະເພດ QR",
                  })}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setQrMode("session")}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                      qrMode === "session"
                        ? "border-navy-500 bg-navy-50 text-navy-700"
                        : "border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {pickLang(lang, {
                      th: "QR ประจำรอบ/อาคาร",
                      vi: "QR theo phiên/tòa",
                      en: "Session / Building",
                      zh: "场次 / 楼栋",
                      lo: "QR ປະຈຳຮອບ/ຕຶກ",
                    })}
                  </button>
                  <button
                    type="button"
                    onClick={() => setQrMode("member")}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                      qrMode === "member"
                        ? "border-navy-500 bg-navy-50 text-navy-700"
                        : "border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {pickLang(lang, {
                      th: "QR รายบุคคล",
                      vi: "QR cá nhân",
                      en: "Resident Pass",
                      zh: "个人通行码",
                      lo: "QR ລາຍບຸກຄົນ",
                    })}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.common.status}
                </label>
                <select
                  value={genType}
                  onChange={(e) =>
                    setGenType(e.target.value as AttendanceLogType)
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                >
                  <option value="check_in">{t.attendance.checkIn}</option>
                  <option value="check_out">{t.attendance.checkOut}</option>
                  <option value="late">{t.attendance.late}</option>
                  <option value="absent">{t.attendance.absent}</option>
                </select>
              </div>

              {qrMode === "session" ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.common.building}
                  </label>
                  <select
                    value={genBuildingId}
                    onChange={(e) => setGenBuildingId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                  >
                    <option value="all">{t.common.all}</option>
                    {buildings.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code} — {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.common.member}
                  </label>
                  <select
                    value={genMemberId}
                    onChange={(e) => setGenMemberId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                  >
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.student_code} — {m.full_name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    {pickLang(lang, {
                      th: "รหัสอ้างอิง",
                      vi: "Mã phiên",
                      en: "Session Token",
                      zh: "会话令牌",
                      lo: "ລະຫັດອ້າງອີງ",
                    })}
                  </span>
                  <Badge variant="slate">{token}</Badge>
                </div>
                <p className="font-mono text-[11px] text-slate-600 break-all bg-white rounded-lg border border-slate-200 px-2.5 py-1.5">
                  {qrPayload}
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setToken(generateSessionToken())}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    {pickLang(lang, {
                      th: "สร้างใหม่",
                      vi: "Làm mới",
                      en: "Refresh",
                      zh: "刷新",
                      lo: "ສ້າງໃໝ່",
                    })}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleCopyPayload}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {pickLang(lang, {
                      th: "คัดลอก",
                      vi: "Sao chép",
                      en: "Copy",
                      zh: "复制",
                      lo: "ສຳເນົາ",
                    })}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleDownloadSvg}
                  >
                    <Download className="h-3.5 w-3.5" />
                    SVG
                  </Button>
                </div>
              </div>
            </div>

            {/* QR Preview */}
            <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-slate-50/50 p-5">
              <div className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200">
                <svg
                  width={200}
                  height={200}
                  viewBox={`0 0 ${qrMatrix.length + 4} ${qrMatrix.length + 4}`}
                  className="block"
                  role="img"
                  aria-label="QR Code"
                >
                  <rect
                    width={qrMatrix.length + 4}
                    height={qrMatrix.length + 4}
                    fill="#ffffff"
                  />
                  {qrMatrix.map((row, r) =>
                    row.map((dark, c) =>
                      dark ? (
                        <rect
                          key={`${r}-${c}`}
                          x={c + 2}
                          y={r + 2}
                          width={1}
                          height={1}
                          fill="#0f172a"
                        />
                      ) : null
                    )
                  )}
                </svg>
              </div>
              <p className="mt-3 text-xs font-medium text-slate-600 text-center">
                {qrMode === "member" && selectedGenMember
                  ? `${selectedGenMember.student_code} • ${selectedGenMember.full_name}`
                  : pickLang(lang, {
                      th: "สแกนหรือนำรหัสไปบันทึกในแท็บถัดไป",
                      vi: "Quét hoặc dùng mã ở tab bên cạnh",
                      en: "Scan or use this token in the Scan / Record tab",
                      zh: "扫描或在“扫码 / 登记”标签中使用此令牌",
                      lo: "ສະແກນ ຫຼື ນຳລະຫັດໄປບັນທຶກໃນແຖບຖັດໄປ",
                    })}
              </p>
              <Button
                type="button"
                size="sm"
                className="mt-3"
                onClick={() => {
                  handleScanInputChange(qrPayload);
                  setTab("scan");
                }}
              >
                <ScanLine className="h-3.5 w-3.5" />
                {pickLang(lang, {
                  th: "ทดสอบสแกนรหัสนี้",
                  vi: "Thử quét mã này",
                  en: "Simulate Scan",
                  zh: "模拟扫码",
                  lo: "ທົດສອບສະແກນລະຫັດນີ້",
                })}
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleRecordQrCheckIn} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {pickLang(lang, {
                  th: "รหัส QR หรือรหัสนักศึกษา (วางหรือสแกน)",
                  vi: "Mã QR hoặc mã sinh viên (dán hoặc quét)",
                  en: "QR Payload or Student Code (paste or scan)",
                  zh: "二维码内容或学号（粘贴或扫码）",
                  lo: "ລະຫັດ QR ຫຼື ລະຫັດນັກສຶກສາ (ວາງ ຫຼື ສະແກນ)",
                })}
              </label>
              <Input
                type="text"
                value={scanInput}
                onChange={(e) => handleScanInputChange(e.target.value)}
                placeholder="DORM-QR|STU001|check_in|... or STU001"
                className="font-mono text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.common.search}
                </label>
                <div className="relative">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    type="text"
                    value={scanSearch}
                    onChange={(e) => setScanSearch(e.target.value)}
                    placeholder={t.members.searchPlaceholder}
                    className="pl-9"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.common.status}
                </label>
                <select
                  value={scanType}
                  onChange={(e) =>
                    setScanType(e.target.value as AttendanceLogType)
                  }
                  className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm bg-white"
                >
                  <option value="check_in">{t.attendance.checkIn}</option>
                  <option value="check_out">{t.attendance.checkOut}</option>
                  <option value="late">{t.attendance.late}</option>
                  <option value="absent">{t.attendance.absent}</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t.common.member} *
              </label>
              <select
                required
                value={scanMemberId}
                onChange={(e) => setScanMemberId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              >
                {filteredScanMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.student_code} — {m.full_name} (
                    {m.room
                      ? `${m.room.building?.code ?? ""}-${m.room.room_number}`
                      : t.members.unassigned}
                    )
                  </option>
                ))}
              </select>
            </div>

            {recentScans.length > 0 && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 space-y-1.5">
                <p className="text-xs font-semibold text-emerald-900 flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  {pickLang(lang, {
                    th: "บันทึกล่าสุดในเซสชันนี้",
                    vi: "Đã ghi nhận gần đây",
                    en: "Recent QR check-ins",
                    zh: "本次会话最近登记",
                    lo: "ບັນທຶກລ່າສຸດໃນຮອບນີ້",
                  })}
                </p>
                {recentScans.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between text-xs text-slate-700 bg-white/80 rounded-lg px-2.5 py-1.5"
                  >
                    <span>
                      <span className="font-semibold">{item.memberName}</span> (
                      {item.studentCode})
                    </span>
                    <span className="text-slate-500">
                      {item.type} • {item.time}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="outline" onClick={onClose}>
                {t.common.cancel}
              </Button>
              <Button
                type="submit"
                disabled={recording || !scanMemberId || !currentUserId}
              >
                {recording ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <UserCheck className="h-4 w-4" />
                )}
                {pickLang(lang, {
                  th: "ยืนยันเช็กชื่อ QR",
                  vi: "Xác nhận điểm danh QR",
                  en: "Confirm QR Check-In",
                  zh: "确认二维码签到",
                  lo: "ຢືນຢັນເຊັກຊື່ QR",
                })}
              </Button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
}
