"use client";

import React, { useMemo, useState } from "react";
import {
  Building2,
  CalendarClock,
  CreditCard,
  Globe2,
  TrendingUp,
  Users,
} from "lucide-react";
import { pickLang, useI18n } from "@/lib/i18n";
import { formatCurrency } from "@/lib/utils";
import type {
  AttendanceLog,
  Building,
  Member,
  Payment,
  Room,
} from "@/types/database";

interface AnalyticsChartsProps {
  buildings: Building[];
  rooms: Room[];
  members: Member[];
  payments: Payment[];
  attendanceLogs: AttendanceLog[];
}

function formatCompactVnd(value: number): string {
  if (value >= 1_000_000_000) {
    return `${(value / 1_000_000_000).toFixed(1).replace(/\.0$/, "")}B`;
  }
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (value >= 1_000) {
    return `${Math.round(value / 1_000)}K`;
  }
  return String(Math.round(value));
}

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const COUNTRY_COLORS = [
  "#1e2e9e",
  "#0ea5e9",
  "#10b981",
  "#f59e0b",
  "#8b5cf6",
  "#64748b",
];

export function AnalyticsCharts({
  buildings,
  rooms,
  members,
  payments,
  attendanceLogs,
}: AnalyticsChartsProps) {
  const { lang } = useI18n();
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);
  const [hoveredDay, setHoveredDay] = useState<string | null>(null);

  // 1. Occupancy rate by building
  const buildingOccupancy = useMemo(() => {
    return buildings.map((b) => {
      const bRooms = rooms.filter((r) => r.building_id === b.id);
      const capacity = bRooms.reduce((sum, r) => sum + (r.capacity || 0), 0);
      const bRoomIds = new Set(bRooms.map((r) => r.id));
      const occupied = members.filter(
        (m) =>
          m.room_id &&
          bRoomIds.has(m.room_id) &&
          (m.status === "active" || m.status === "on_leave")
      ).length;
      const free = Math.max(0, capacity - occupied);
      const rate = capacity > 0 ? Math.round((occupied / capacity) * 100) : 0;
      return {
        id: b.id,
        code: b.code || b.name,
        name: b.name,
        capacity,
        occupied,
        free,
        rate,
      };
    });
  }, [buildings, rooms, members]);

  const totalOccupancy = useMemo(() => {
    const capacity = buildingOccupancy.reduce((s, b) => s + b.capacity, 0);
    const occupied = buildingOccupancy.reduce((s, b) => s + b.occupied, 0);
    const rate = capacity > 0 ? Math.round((occupied / capacity) * 100) : 0;
    return { capacity, occupied, rate };
  }, [buildingOccupancy]);

  const maxBuildingCapacity = useMemo(
    () => Math.max(1, ...buildingOccupancy.map((b) => Math.max(b.capacity, b.occupied))),
    [buildingOccupancy]
  );

  // 2. Monthly fee collection summary (paid vs unpaid/partial in VND)
  const monthlyFeeSummary = useMemo(() => {
    const map = new Map<
      string,
      {
        month: string;
        paid: number;
        unpaid: number;
        total: number;
        paidCount: number;
        partialCount: number;
        unpaidCount: number;
      }
    >();

    for (const p of payments) {
      const key = p.billing_month || "-";
      const cur = map.get(key) ?? {
        month: key,
        paid: 0,
        unpaid: 0,
        total: 0,
        paidCount: 0,
        partialCount: 0,
        unpaidCount: 0,
      };
      const amount = Number(p.amount || 0);
      const paidAmt = Math.min(amount, Number(p.paid_amount || 0));
      const remaining = Math.max(0, amount - paidAmt);

      cur.paid += paidAmt;
      cur.unpaid += remaining;
      cur.total += amount;

      if (p.status === "paid") cur.paidCount += 1;
      else if (p.status === "partial") cur.partialCount += 1;
      else cur.unpaidCount += 1;

      map.set(key, cur);
    }

    return Array.from(map.values())
      .sort((a, b) => a.month.localeCompare(b.month))
      .slice(-6);
  }, [payments]);

  const feeTotals = useMemo(() => {
    let paid = 0;
    let unpaid = 0;
    let paidCount = 0;
    let partialCount = 0;
    let unpaidCount = 0;

    for (const p of payments) {
      const amount = Number(p.amount || 0);
      const paidAmt = Math.min(amount, Number(p.paid_amount || 0));
      paid += paidAmt;
      unpaid += Math.max(0, amount - paidAmt);
      if (p.status === "paid") paidCount += 1;
      else if (p.status === "partial") partialCount += 1;
      else unpaidCount += 1;
    }

    const total = paid + unpaid;
    const rate = total > 0 ? Math.round((paid / total) * 100) : 0;
    return {
      paid,
      unpaid,
      total,
      rate,
      paidCount,
      partialCount,
      unpaidCount,
      invoiceCount: paidCount + partialCount + unpaidCount,
    };
  }, [payments]);

  const maxMonthlyFee = useMemo(
    () =>
      Math.max(
        1,
        ...monthlyFeeSummary.map((m) => Math.max(m.paid, m.unpaid, m.total))
      ),
    [monthlyFeeSummary]
  );

  // 3a. Gender & Nationality distribution
  const residentMembers = useMemo(() => {
    const active = members.filter(
      (m) => m.status === "active" || m.status === "on_leave"
    );
    return active.length > 0 ? active : members;
  }, [members]);

  const genderStats = useMemo(() => {
    let male = 0;
    let female = 0;
    let other = 0;
    for (const m of residentMembers) {
      if (m.gender === "male") male += 1;
      else if (m.gender === "female") female += 1;
      else other += 1;
    }
    const total = residentMembers.length;
    return {
      total,
      items: [
        {
          key: "male",
          label: pickLang(lang, {
            th: "ชาย",
            vi: "Nam",
            en: "Male",
            zh: "男",
            lo: "ຊາຍ",
          }),
          count: male,
          color: "#2546eb",
        },
        {
          key: "female",
          label: pickLang(lang, {
            th: "หญิง",
            vi: "Nữ",
            en: "Female",
            zh: "女",
            lo: "ຍິງ",
          }),
          count: female,
          color: "#ec4899",
        },
        {
          key: "other",
          label: pickLang(lang, {
            th: "อื่นๆ",
            vi: "Khác",
            en: "Other",
            zh: "其他",
            lo: "ອື່ນໆ",
          }),
          count: other,
          color: "#94a3b8",
        },
      ].filter((item) => item.count > 0 || item.key !== "other"),
    };
  }, [residentMembers, lang]);

  const nationalityStats = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of residentMembers) {
      const country = (m.country || "").trim() || "-";
      counts.set(country, (counts.get(country) ?? 0) + 1);
    }
    const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
    const top = sorted.slice(0, 5).map(([country, count], idx) => ({
      country,
      count,
      color: COUNTRY_COLORS[idx % COUNTRY_COLORS.length],
    }));
    if (sorted.length > 5) {
      const restCount = sorted.slice(5).reduce((sum, [, c]) => sum + c, 0);
      top.push({
        country: pickLang(lang, {
          th: "อื่นๆ",
          vi: "Khác",
          en: "Other",
          zh: "其他",
          lo: "ອື່ນໆ",
        }),
        count: restCount,
        color: COUNTRY_COLORS[5],
      });
    }
    return {
      total: residentMembers.length,
      items: top,
    };
  }, [residentMembers, lang]);

  // 3b. 7-day attendance trend
  const attendanceTrend = useMemo(() => {
    const days: {
      key: string;
      label: string;
      checkIn: number;
      late: number;
      checkOut: number;
      absent: number;
      total: number;
    }[] = [];

    const now = new Date();
    const dayMap = new Map<string, (typeof days)[number]>();

    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = toLocalDateKey(d);
      const label = `${String(d.getMonth() + 1).padStart(2, "0")}/${String(
        d.getDate()
      ).padStart(2, "0")}`;
      const entry = {
        key,
        label,
        checkIn: 0,
        late: 0,
        checkOut: 0,
        absent: 0,
        total: 0,
      };
      days.push(entry);
      dayMap.set(key, entry);
    }

    for (const log of attendanceLogs) {
      if (!log.recorded_at) continue;
      const d = new Date(log.recorded_at);
      if (Number.isNaN(d.getTime())) continue;
      const key = toLocalDateKey(d);
      const bucket = dayMap.get(key);
      if (!bucket) continue;

      if (log.log_type === "check_in") bucket.checkIn += 1;
      else if (log.log_type === "late") bucket.late += 1;
      else if (log.log_type === "check_out") bucket.checkOut += 1;
      else if (log.log_type === "absent") bucket.absent += 1;
      bucket.total += 1;
    }

    return days;
  }, [attendanceLogs]);

  const maxAttendanceDay = useMemo(
    () => Math.max(1, ...attendanceTrend.map((d) => d.total)),
    [attendanceTrend]
  );

  // SVG Donut geometry for Gender
  const donutSegments = useMemo(() => {
    const radius = 42;
    const circumference = 2 * Math.PI * radius;
    const total = genderStats.total || 1;
    let offset = 0;

    return genderStats.items.map((item) => {
      const fraction = genderStats.total > 0 ? item.count / total : 0;
      const length = fraction * circumference;
      const seg = {
        ...item,
        radius,
        circumference,
        dasharray: `${length} ${circumference - length}`,
        dashoffset: -offset,
      };
      offset += length;
      return seg;
    });
  }, [genderStats]);

  const activeMonthDetail = useMemo(
    () =>
      monthlyFeeSummary.find((m) => m.month === hoveredMonth) ??
      monthlyFeeSummary[monthlyFeeSummary.length - 1] ??
      null,
    [monthlyFeeSummary, hoveredMonth]
  );

  const activeDayDetail = useMemo(
    () =>
      attendanceTrend.find((d) => d.key === hoveredDay) ??
      attendanceTrend[attendanceTrend.length - 1] ??
      null,
    [attendanceTrend, hoveredDay]
  );

  return (
    <section className="space-y-5">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="rounded-xl bg-navy-50 p-2 text-navy-700">
            <TrendingUp className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {pickLang(lang, {
                th: "การวิเคราะห์ข้อมูลหอพัก",
                vi: "Phân tích dữ liệu ký túc xá",
                en: "Dormitory Analytics",
                zh: "宿舍数据分析",
                lo: "ການວິເຄາະຂໍ້ມູນຫໍພັກ",
              })}
            </h2>
            <p className="text-xs text-slate-500">
              {pickLang(lang, {
                th: "อัตราการเข้าพัก การจัดเก็บค่าธรรมเนียม ประชากรศาสตร์ และแนวโน้มการเช็คชื่อ 7 วัน",
                vi: "Tỷ lệ lấp đầy, thu phí hàng tháng, nhân khẩu học & xu hướng điểm danh 7 ngày",
                en: "Building occupancy, monthly fee collection, demographics & 7-day attendance trend",
                zh: "楼栋入住率、月度收费汇总、人口分布及7天考勤趋势",
                lo: "ອັດຕາການເຂົ້າພັກ, ການເກັບຄ່າທຳນຽມ, ປະຊາກອນສາດ ແລະ ແນວໂນ້ມການເຊັກຊື່ 7 ວັນ",
              })}
            </p>
          </div>
        </div>
      </div>

      {/* Row 1: Occupancy by Building + Monthly Fee Collection Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* 1. Occupancy Rate by Building */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-navy-600 shrink-0" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    {pickLang(lang, {
                      th: "อัตราการเข้าพักแยกตามอาคาร",
                      vi: "Tỷ lệ lấp đầy theo tòa nhà",
                      en: "Occupancy Rate by Building",
                      zh: "各楼栋入住率",
                      lo: "ອັດຕາການເຂົ້າພັກແຍກຕາມອາຄານ",
                    })}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {pickLang(lang, {
                      th: "ความจุเตียงทั้งหมดเทียบกับจำนวนผู้เข้าพักปัจจุบัน",
                      vi: "Sức chứa giường so với số lượng đang ở",
                      en: "Bed capacity vs. currently occupied beds",
                      zh: "总床位容量与当前已入住对比",
                      lo: "ຄວາມຈຸຕຽງທັງໝົດທຽບກັບຈຳນວນຜູ້ເຂົ້າພັກປັດຈຸບັນ",
                    })}
                  </p>
                </div>
              </div>
              <div className="shrink-0 rounded-xl bg-navy-50 px-2.5 py-1 text-right">
                <span className="block text-sm font-bold text-navy-800">
                  {totalOccupancy.rate}%
                </span>
                <span className="block text-[10px] text-navy-600">
                  {totalOccupancy.occupied}/{totalOccupancy.capacity}
                </span>
              </div>
            </div>

            {buildingOccupancy.length === 0 ? (
              <div className="h-52 flex items-center justify-center text-sm text-slate-400">
                {pickLang(lang, {
                  th: "ไม่มีข้อมูลอาคาร",
                  vi: "Không có dữ liệu tòa nhà",
                  en: "No building data",
                  zh: "暂无楼栋数据",
                  lo: "ບໍ່ມີຂໍ້ມູນອາຄານ",
                })}
              </div>
            ) : (
              <div className="space-y-4">
                {/* SVG Grouped Bar Chart */}
                <div className="w-full overflow-x-auto">
                  <svg
                    viewBox={`0 0 ${Math.max(320, buildingOccupancy.length * 88)} 175`}
                    className="w-full h-44"
                    role="img"
                    aria-label="Occupancy rate by building"
                  >
                    {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
                      const y = 135 - tick * 110;
                      const val = Math.round(maxBuildingCapacity * tick);
                      return (
                        <g key={tick}>
                          <line
                            x1={32}
                            y1={y}
                            x2={Math.max(320, buildingOccupancy.length * 88) - 10}
                            y2={y}
                            stroke="#e2e8f0"
                            strokeDasharray="3 3"
                          />
                          <text
                            x={26}
                            y={y + 3}
                            textAnchor="end"
                            className="fill-slate-400 text-[9px]"
                          >
                            {val}
                          </text>
                        </g>
                      );
                    })}

                    {buildingOccupancy.map((b, idx) => {
                      const slotWidth =
                        (Math.max(320, buildingOccupancy.length * 88) - 46) /
                        buildingOccupancy.length;
                      const cx = 36 + idx * slotWidth + slotWidth / 2;
                      const capH = (b.capacity / maxBuildingCapacity) * 110;
                      const occH = (b.occupied / maxBuildingCapacity) * 110;
                      const barW = Math.min(22, slotWidth * 0.28);

                      return (
                        <g key={b.id}>
                          {/* Capacity Bar */}
                          <rect
                            x={cx - barW - 2}
                            y={135 - capH}
                            width={barW}
                            height={Math.max(2, capH)}
                            rx={4}
                            fill="#cbd5e1"
                          />
                          {/* Occupied Bar */}
                          <rect
                            x={cx + 2}
                            y={135 - occH}
                            width={barW}
                            height={Math.max(2, occH)}
                            rx={4}
                            fill="#2546eb"
                          />
                          {/* Rate label */}
                          <text
                            x={cx}
                            y={Math.min(135 - capH, 135 - occH) - 6}
                            textAnchor="middle"
                            className="fill-navy-800 text-[10px] font-bold"
                          >
                            {b.rate}%
                          </text>
                          {/* Building code */}
                          <text
                            x={cx}
                            y={152}
                            textAnchor="middle"
                            className="fill-slate-700 text-[10px] font-semibold"
                          >
                            {b.code}
                          </text>
                          <text
                            x={cx}
                            y={164}
                            textAnchor="middle"
                            className="fill-slate-400 text-[9px]"
                          >
                            {b.occupied}/{b.capacity}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>

                {/* Legend */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs text-slate-600">
                  <div className="flex items-center gap-4">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-slate-300" />
                      {pickLang(lang, {
                        th: "ความจุทั้งหมด",
                        vi: "Tổng sức chứa",
                        en: "Capacity",
                        zh: "总床位",
                        lo: "ຄວາມຈຸທັງໝົດ",
                      })}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-[#2546eb]" />
                      {pickLang(lang, {
                        th: "เข้าพักแล้ว",
                        vi: "Đã lấp đầy",
                        en: "Occupied",
                        zh: "已入住",
                        lo: "ເຂົ້າພັກແລ້ວ",
                      })}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {pickLang(lang, {
                      th: `ว่าง ${totalOccupancy.capacity - totalOccupancy.occupied} เตียง`,
                      vi: `Còn trống ${totalOccupancy.capacity - totalOccupancy.occupied} giường`,
                      en: `${totalOccupancy.capacity - totalOccupancy.occupied} beds free`,
                      zh: `空余 ${totalOccupancy.capacity - totalOccupancy.occupied} 床位`,
                      lo: `ວ່າງ ${totalOccupancy.capacity - totalOccupancy.occupied} ຕຽງ`,
                    })}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 2. Monthly Fee Collection Summary (Paid vs Unpaid/Partial in VND) */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-emerald-600 shrink-0" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    {pickLang(lang, {
                      th: "สรุปการจัดเก็บค่าธรรมเนียมรายเดือน (VND)",
                      vi: "Tổng hợp thu phí hàng tháng (VND)",
                      en: "Monthly Fee Collection Summary (VND)",
                      zh: "月度收费汇总 (VND)",
                      lo: "ສະຫຼຸບການເກັບຄ່າທຳນຽມລາຍເດືອນ (VND)",
                    })}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {pickLang(lang, {
                      th: "ยอดชำระแล้วเทียบกับยอดค้างชำระ / ชำระบางส่วน",
                      vi: "Đã thanh toán so với chưa đóng / đóng một phần",
                      en: "Paid vs. unpaid & partial balance",
                      zh: "已缴金额与未缴/部分缴费对比",
                      lo: "ຍອດຊຳລະແລ້ວທຽບກັບຍອດຄ້າງຊຳລະ / ຊຳລະບາງສ່ວນ",
                    })}
                  </p>
                </div>
              </div>
              <div className="shrink-0 rounded-xl bg-emerald-50 px-2.5 py-1 text-right">
                <span className="block text-sm font-bold text-emerald-700">
                  {feeTotals.rate}%
                </span>
                <span className="block text-[10px] text-emerald-600">
                  {pickLang(lang, {
                    th: "เก็บได้",
                    vi: "Đã thu",
                    en: "Collected",
                    zh: "已收率",
                    lo: "ເກັບໄດ້",
                  })}
                </span>
              </div>
            </div>

            {/* Summary KPIs in VND */}
            <div className="grid grid-cols-2 gap-2.5 mb-3">
              <div className="rounded-xl bg-emerald-50/70 border border-emerald-100 px-3 py-2">
                <span className="text-[11px] font-medium text-emerald-700">
                  {pickLang(lang, {
                    th: "ชำระแล้วทั้งหมด",
                    vi: "Tổng đã thu",
                    en: "Total Paid",
                    zh: "累计已缴",
                    lo: "ຊຳລະແລ້ວທັງໝົດ",
                  })}
                </span>
                <p className="text-sm font-bold text-emerald-900 truncate">
                  {formatCurrency(feeTotals.paid, lang)}
                </p>
              </div>
              <div className="rounded-xl bg-rose-50/70 border border-rose-100 px-3 py-2">
                <span className="text-[11px] font-medium text-rose-700">
                  {pickLang(lang, {
                    th: "ค้างชำระ / บางส่วน",
                    vi: "Chưa đóng / Một phần",
                    en: "Unpaid / Partial",
                    zh: "未缴 / 部分缴费",
                    lo: "ຄ້າງຊຳລະ / ບາງສ່ວນ",
                  })}
                </span>
                <p className="text-sm font-bold text-rose-900 truncate">
                  {formatCurrency(feeTotals.unpaid, lang)}
                </p>
              </div>
            </div>

            {monthlyFeeSummary.length === 0 ? (
              <div className="h-44 flex items-center justify-center text-sm text-slate-400">
                {pickLang(lang, {
                  th: "ไม่มีข้อมูลการชำระเงิน",
                  vi: "Không có dữ liệu thanh toán",
                  en: "No payment data",
                  zh: "暂无缴费数据",
                  lo: "ບໍ່ມີຂໍ້ມູນການຊຳລະເງິນ",
                })}
              </div>
            ) : (
              <div>
                <svg
                  viewBox="0 0 380 155"
                  className="w-full h-40"
                  role="img"
                  aria-label="Monthly fee collection summary"
                >
                  {[0, 0.5, 1].map((tick) => {
                    const y = 122 - tick * 98;
                    const val = maxMonthlyFee * tick;
                    return (
                      <g key={tick}>
                        <line
                          x1={42}
                          y1={y}
                          x2={370}
                          y2={y}
                          stroke="#e2e8f0"
                          strokeDasharray="3 3"
                        />
                        <text
                          x={38}
                          y={y + 3}
                          textAnchor="end"
                          className="fill-slate-400 text-[9px]"
                        >
                          {formatCompactVnd(val)}
                        </text>
                      </g>
                    );
                  })}

                  {monthlyFeeSummary.map((m, idx) => {
                    const slotW = (370 - 48) / monthlyFeeSummary.length;
                    const cx = 48 + idx * slotW + slotW / 2;
                    const barW = Math.min(18, slotW * 0.28);
                    const paidH = (m.paid / maxMonthlyFee) * 98;
                    const unpaidH = (m.unpaid / maxMonthlyFee) * 98;
                    const isSelected = activeMonthDetail?.month === m.month;

                    return (
                      <g
                        key={m.month}
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredMonth(m.month)}
                        onMouseLeave={() => setHoveredMonth(null)}
                      >
                        <rect
                          x={cx - slotW / 2 + 2}
                          y={14}
                          width={slotW - 4}
                          height={112}
                          rx={6}
                          fill={isSelected ? "#f8fafc" : "transparent"}
                        />
                        <rect
                          x={cx - barW - 1.5}
                          y={122 - paidH}
                          width={barW}
                          height={Math.max(2, paidH)}
                          rx={3}
                          fill="#10b981"
                        />
                        <rect
                          x={cx + 1.5}
                          y={122 - unpaidH}
                          width={barW}
                          height={Math.max(2, unpaidH)}
                          rx={3}
                          fill="#f43f5e"
                        />
                        <text
                          x={cx}
                          y={140}
                          textAnchor="middle"
                          className={`text-[9px] ${
                            isSelected
                              ? "fill-slate-900 font-bold"
                              : "fill-slate-500"
                          }`}
                        >
                          {m.month}
                        </text>
                      </g>
                    );
                  })}
                </svg>

                {/* Active Month Detail & Legend */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                  <div className="flex items-center gap-3 text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
                      {pickLang(lang, {
                        th: "ชำระแล้ว",
                        vi: "Đã thu",
                        en: "Paid",
                        zh: "已缴",
                        lo: "ຊຳລະແລ້ວ",
                      })}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" />
                      {pickLang(lang, {
                        th: "ค้างชำระ",
                        vi: "Chưa thu",
                        en: "Unpaid",
                        zh: "未缴",
                        lo: "ຄ້າງຊຳລະ",
                      })}
                    </span>
                  </div>
                  {activeMonthDetail && (
                    <span className="text-[11px] font-medium text-slate-600">
                      {activeMonthDetail.month}:{" "}
                      <strong className="text-emerald-700">
                        {formatCurrency(activeMonthDetail.paid, lang)}
                      </strong>{" "}
                      /{" "}
                      <strong className="text-rose-600">
                        {formatCurrency(activeMonthDetail.unpaid, lang)}
                      </strong>
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Row 2: Gender / Nationality Distribution + 7-Day Attendance Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* 3a. Gender & Nationality Distribution */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-navy-600" />
              <h3 className="text-sm font-semibold text-slate-900">
                {pickLang(lang, {
                  th: "สัดส่วนเพศและสัญชาติผู้พักอาศัย",
                  vi: "Phân bố giới tính & quốc tịch",
                  en: "Gender & Nationality Distribution",
                  zh: "性别与国籍分布",
                  lo: "ອັດຕາສ່ວນເພດ ແລະ ສັນຊາດຜູ້ພັກອາໄສ",
                })}
              </h3>
            </div>
            <span className="text-xs font-semibold text-slate-500">
              {residentMembers.length}{" "}
              {pickLang(lang, {
                th: "คน",
                vi: "người",
                en: "residents",
                zh: "人",
                lo: "ຄົນ",
              })}
            </span>
          </div>

          {residentMembers.length === 0 ? (
            <div className="h-48 flex items-center justify-center text-sm text-slate-400">
              {pickLang(lang, {
                th: "ไม่มีข้อมูลสมาชิก",
                vi: "Không có dữ liệu thành viên",
                en: "No member data",
                zh: "暂无成员数据",
                lo: "ບໍ່ມີຂໍ້ມູນສະມາຊິກ",
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 items-center">
              {/* Gender Donut */}
              <div className="flex items-center gap-4">
                <div className="relative h-28 w-28 shrink-0">
                  <svg viewBox="0 0 110 110" className="h-full w-full -rotate-90">
                    <circle
                      cx={55}
                      cy={55}
                      r={42}
                      fill="none"
                      stroke="#f1f5f9"
                      strokeWidth={14}
                    />
                    {donutSegments.map((seg) => (
                      <circle
                        key={seg.key}
                        cx={55}
                        cy={55}
                        r={seg.radius}
                        fill="none"
                        stroke={seg.color}
                        strokeWidth={14}
                        strokeDasharray={seg.dasharray}
                        strokeDashoffset={seg.dashoffset}
                      />
                    ))}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-lg font-bold text-slate-900">
                      {genderStats.total}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {pickLang(lang, {
                        th: "ทั้งหมด",
                        vi: "Tổng",
                        en: "Total",
                        zh: "总计",
                        lo: "ທັງໝົດ",
                      })}
                    </span>
                  </div>
                </div>

                <div className="space-y-2 min-w-0 flex-1">
                  {genderStats.items.map((item) => {
                    const pct =
                      genderStats.total > 0
                        ? Math.round((item.count / genderStats.total) * 100)
                        : 0;
                    return (
                      <div
                        key={item.key}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="inline-flex items-center gap-1.5 text-slate-700 truncate">
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: item.color }}
                          />
                          {item.label}
                        </span>
                        <span className="font-semibold text-slate-900 shrink-0">
                          {item.count}{" "}
                          <span className="text-slate-400 font-normal">
                            ({pct}%)
                          </span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Nationality Breakdown */}
              <div className="space-y-2.5 border-t sm:border-t-0 sm:border-l border-slate-100 pt-3 sm:pt-0 sm:pl-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <Globe2 className="h-3.5 w-3.5 text-sky-600" />
                  <span>
                    {pickLang(lang, {
                      th: "สัญชาติ / ประเทศ",
                      vi: "Quốc tịch / Quốc gia",
                      en: "Nationality / Country",
                      zh: "国籍分布",
                      lo: "ສັນຊາດ / ປະເທດ",
                    })}
                  </span>
                </div>
                <div className="space-y-2">
                  {nationalityStats.items.map((item) => {
                    const pct =
                      nationalityStats.total > 0
                        ? Math.round((item.count / nationalityStats.total) * 100)
                        : 0;
                    return (
                      <div key={item.country} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-700 truncate font-medium">
                            {item.country}
                          </span>
                          <span className="text-slate-500 shrink-0">
                            {item.count} ({pct}%)
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${pct}%`,
                              backgroundColor: item.color,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 3b. 7-Day Attendance Trend */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="flex items-center gap-2">
                <CalendarClock className="h-4 w-4 text-sky-600 shrink-0" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    {pickLang(lang, {
                      th: "แนวโน้มการเข้า-ออกย้อนหลัง 7 วัน",
                      vi: "Xu hướng điểm danh 7 ngày qua",
                      en: "7-Day Attendance Trend",
                      zh: "近7天考勤趋势",
                      lo: "ແນວໂນ້ມການເຂົ້າ-ອອກຍ້ອນຫຼັງ 7 ວັນ",
                    })}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {pickLang(lang, {
                      th: "เข้าหอพัก สาย ออกหอพัก และขาดเรียนรายวัน",
                      vi: "Vào, trễ, ra ngoài và vắng mặt theo ngày",
                      en: "Daily check-in, late, check-out & absent logs",
                      zh: "每日签到、迟到、外出及缺勤记录",
                      lo: "ເຂົ້າຫໍພັກ, ຊ້າ, ອອກຫໍພັກ ແລະ ຂາດຮຽນລາຍວັນ",
                    })}
                  </p>
                </div>
              </div>
              {activeDayDetail && (
                <div className="shrink-0 rounded-xl bg-slate-50 border border-slate-200 px-2.5 py-1 text-right">
                  <span className="block text-[10px] text-slate-500">
                    {activeDayDetail.label}
                  </span>
                  <span className="block text-xs font-bold text-slate-900">
                    {activeDayDetail.total}{" "}
                    {pickLang(lang, {
                      th: "รายการ",
                      vi: "lượt",
                      en: "logs",
                      zh: "条",
                      lo: "ລາຍການ",
                    })}
                  </span>
                </div>
              )}
            </div>

            <svg
              viewBox="0 0 380 155"
              className="w-full h-40"
              role="img"
              aria-label="7-day attendance trend"
            >
              {[0, 0.5, 1].map((tick) => {
                const y = 122 - tick * 96;
                const val = Math.round(maxAttendanceDay * tick);
                return (
                  <g key={tick}>
                    <line
                      x1={32}
                      y1={y}
                      x2={370}
                      y2={y}
                      stroke="#e2e8f0"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={26}
                      y={y + 3}
                      textAnchor="end"
                      className="fill-slate-400 text-[9px]"
                    >
                      {val}
                    </text>
                  </g>
                );
              })}

              {attendanceTrend.map((d, idx) => {
                const slotW = (370 - 38) / 7;
                const cx = 38 + idx * slotW + slotW / 2;
                const barW = Math.min(24, slotW * 0.52);

                const hCheckIn = (d.checkIn / maxAttendanceDay) * 96;
                const hLate = (d.late / maxAttendanceDay) * 96;
                const hCheckOut = (d.checkOut / maxAttendanceDay) * 96;
                const hAbsent = (d.absent / maxAttendanceDay) * 96;

                let yCursor = 122;
                const yCheckIn = (yCursor -= hCheckIn);
                const yLate = (yCursor -= hLate);
                const yCheckOut = (yCursor -= hCheckOut);
                const yAbsent = (yCursor -= hAbsent);

                const isSelected = activeDayDetail?.key === d.key;

                return (
                  <g
                    key={d.key}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredDay(d.key)}
                    onMouseLeave={() => setHoveredDay(null)}
                  >
                    <rect
                      x={cx - slotW / 2 + 2}
                      y={16}
                      width={slotW - 4}
                      height={110}
                      rx={6}
                      fill={isSelected ? "#f8fafc" : "transparent"}
                    />
                    {d.total === 0 ? (
                      <rect
                        x={cx - barW / 2}
                        y={119}
                        width={barW}
                        height={3}
                        rx={1.5}
                        fill="#e2e8f0"
                      />
                    ) : (
                      <>
                        {hCheckIn > 0 && (
                          <rect
                            x={cx - barW / 2}
                            y={yCheckIn}
                            width={barW}
                            height={hCheckIn}
                            fill="#10b981"
                          />
                        )}
                        {hLate > 0 && (
                          <rect
                            x={cx - barW / 2}
                            y={yLate}
                            width={barW}
                            height={hLate}
                            fill="#f59e0b"
                          />
                        )}
                        {hCheckOut > 0 && (
                          <rect
                            x={cx - barW / 2}
                            y={yCheckOut}
                            width={barW}
                            height={hCheckOut}
                            fill="#0ea5e9"
                          />
                        )}
                        {hAbsent > 0 && (
                          <rect
                            x={cx - barW / 2}
                            y={yAbsent}
                            width={barW}
                            height={hAbsent}
                            fill="#f43f5e"
                          />
                        )}
                      </>
                    )}
                    <text
                      x={cx}
                      y={140}
                      textAnchor="middle"
                      className={`text-[9px] ${
                        isSelected
                          ? "fill-slate-900 font-bold"
                          : "fill-slate-500"
                      }`}
                    >
                      {d.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Legend & Selected Day Breakdown */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px] text-slate-600">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-sm bg-emerald-500" />
                {pickLang(lang, {
                  th: "เข้า",
                  vi: "Vào",
                  en: "In",
                  zh: "签到",
                  lo: "ເຂົ້າ",
                })}
                {activeDayDetail ? ` (${activeDayDetail.checkIn})` : ""}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-sm bg-amber-500" />
                {pickLang(lang, {
                  th: "สาย",
                  vi: "Trễ",
                  en: "Late",
                  zh: "迟到",
                  lo: "ຊ້າ",
                })}
                {activeDayDetail ? ` (${activeDayDetail.late})` : ""}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-sm bg-sky-500" />
                {pickLang(lang, {
                  th: "ออก",
                  vi: "Ra",
                  en: "Out",
                  zh: "外出",
                  lo: "ອອກ",
                })}
                {activeDayDetail ? ` (${activeDayDetail.checkOut})` : ""}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-sm bg-rose-500" />
                {pickLang(lang, {
                  th: "ขาด",
                  vi: "Vắng",
                  en: "Absent",
                  zh: "缺勤",
                  lo: "ຂາດ",
                })}
                {activeDayDetail ? ` (${activeDayDetail.absent})` : ""}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
