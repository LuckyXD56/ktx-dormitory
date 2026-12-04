"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  RefreshCw,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/providers/ToastProvider";
import { pickLang, useI18n } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";
import { cn, formatDate } from "@/lib/utils";
import type { Member } from "@/types/database";

type MemberWithContract = Member & {
  contract_end_date?: string | null;
};

type ExpiryBucket = "expired" | "within7" | "within14" | "within30";

interface ExpiringMemberItem {
  member: MemberWithContract;
  endDate: Date;
  endDateStr: string;
  daysRemaining: number;
  bucket: ExpiryBucket;
}

interface ContractExpiryBannerProps {
  members: Member[];
  canEdit?: boolean;
  onExtended?: () => Promise<void> | void;
}

function parseDateOnly(value: string | null | undefined): Date | null {
  if (!value) return null;
  const datePart = value.slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datePart);
  if (!match) {
    const fallback = new Date(value);
    if (Number.isNaN(fallback.getTime())) return null;
    return new Date(
      fallback.getFullYear(),
      fallback.getMonth(),
      fallback.getDate()
    );
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(year, month - 1, day);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
}

function formatDateOnly(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addMonths(date: Date, months: number): Date {
  const targetMonth = date.getMonth() + months;
  const result = new Date(date.getFullYear(), targetMonth, 1);
  const lastDayOfTargetMonth = new Date(
    result.getFullYear(),
    result.getMonth() + 1,
    0
  ).getDate();
  result.setDate(Math.min(date.getDate(), lastDayOfTargetMonth));
  return result;
}

function getTodayMidnight(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function isMissingColumnError(error: { code?: string; message?: string }): boolean {
  const msg = (error.message ?? "").toLowerCase();
  return (
    error.code === "42703" ||
    error.code === "PGRST204" ||
    (msg.includes("contract_end_date") &&
      (msg.includes("column") || msg.includes("schema cache")))
  );
}

export function ContractExpiryBanner({
  members,
  canEdit = true,
  onExtended,
}: ContractExpiryBannerProps) {
  const { lang } = useI18n();
  const { showToast } = useToast();

  const [expanded, setExpanded] = useState(false);
  const [activeFilter, setActiveFilter] = useState<ExpiryBucket | "all">("all");
  const [extendingKey, setExtendingKey] = useState<string | null>(null);
  const [optimisticDates, setOptimisticDates] = useState<Record<string, string>>({});

  const { items, counts } = useMemo(() => {
    const today = getTodayMidnight();
    const list: ExpiringMemberItem[] = [];
    const bucketCounts: Record<ExpiryBucket, number> = {
      expired: 0,
      within7: 0,
      within14: 0,
      within30: 0,
    };

    for (const raw of members) {
      if (raw.status !== "active" && raw.status !== "on_leave") continue;
      const member = raw as MemberWithContract;

      const explicitEnd = parseDateOnly(
        optimisticDates[member.id] ?? member.contract_end_date
      );
      let endDate = explicitEnd;
      if (!endDate) {
        const checkIn = parseDateOnly(member.check_in_date);
        if (!checkIn) continue;
        endDate = addMonths(checkIn, 12);
      }

      const daysRemaining = Math.round(
        (endDate.getTime() - today.getTime()) / 86_400_000
      );

      let bucket: ExpiryBucket | null = null;
      if (daysRemaining < 0) bucket = "expired";
      else if (daysRemaining <= 7) bucket = "within7";
      else if (daysRemaining <= 14) bucket = "within14";
      else if (daysRemaining <= 30) bucket = "within30";

      if (!bucket) continue;

      bucketCounts[bucket] += 1;
      list.push({
        member,
        endDate,
        endDateStr: formatDateOnly(endDate),
        daysRemaining,
        bucket,
      });
    }

    list.sort((a, b) => a.daysRemaining - b.daysRemaining);
    return { items: list, counts: bucketCounts };
  }, [members, optimisticDates]);

  const visibleItems = useMemo(() => {
    if (activeFilter === "all") return items;
    return items.filter((item) => item.bucket === activeFilter);
  }, [items, activeFilter]);

  if (items.length === 0) {
    return null;
  }

  const handleExtend = async (item: ExpiringMemberItem, months: 6 | 12) => {
    const key = `${item.member.id}:${months}`;
    setExtendingKey(key);
    try {
      const supabase = createClient();
      if (!supabase) {
        throw new Error(
          pickLang(lang, {
            th: "ยังไม่ได้ตั้งค่าการเชื่อมต่อฐานข้อมูล",
            vi: "Chưa cấu hình kết nối cơ sở dữ liệu",
            en: "Database connection is not configured",
            zh: "尚未配置数据库连接",
            lo: "ຍັງບໍ່ໄດ້ຕັ້ງຄ່າການເຊື່ອມຕໍ່ຖານຂໍ້ມູນ",
          })
        );
      }

      const today = getTodayMidnight();
      const baseDate =
        item.endDate.getTime() >= today.getTime() ? item.endDate : today;
      const nextDate = addMonths(baseDate, months);
      const nextDateStr = formatDateOnly(nextDate);

      const { error } = await supabase
        .from("members")
        .update({ contract_end_date: nextDateStr })
        .eq("id", item.member.id);

      if (error) {
        if (isMissingColumnError(error)) {
          showToast(
            pickLang(lang, {
              th: "ฐานข้อมูลยังไม่มีคอลัมน์ contract_end_date กรุณารัน migration ก่อน",
              vi: "Cơ sở dữ liệu chưa có cột contract_end_date, vui lòng chạy migration trước",
              en: "The contract_end_date column is not on the database yet. Please run the migration first.",
              zh: "数据库尚无 contract_end_date 字段，请先执行迁移脚本。",
              lo: "ຖານຂໍ້ມູນຍັງບໍ່ມີຄໍລัม contract_end_date ກະລຸນາລັນ migration ກ່ອນ",
            }),
            "error"
          );
          return;
        }
        throw new Error(error.message);
      }

      setOptimisticDates((prev) => ({
        ...prev,
        [item.member.id]: nextDateStr,
      }));

      showToast(
        pickLang(lang, {
          th: `ต่อสัญญา ${item.member.full_name} ถึง ${formatDate(nextDateStr, lang)} แล้ว`,
          vi: `Đã gia hạn hợp đồng cho ${item.member.full_name} đến ${formatDate(nextDateStr, lang)}`,
          en: `Extended ${item.member.full_name}'s contract to ${formatDate(nextDateStr, lang)}`,
          zh: `已将 ${item.member.full_name} 的合同延长至 ${formatDate(nextDateStr, lang)}`,
          lo: `ຕໍ່ສັນຍາ ${item.member.full_name} ຮອດ ${formatDate(nextDateStr, lang)} ແລ້ວ`,
        }),
        "success"
      );

      await onExtended?.();
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : pickLang(lang, {
              th: "ไม่สามารถต่อสัญญาได้",
              vi: "Không thể gia hạn hợp đồng",
              en: "Failed to extend contract",
              zh: "合同续期失败",
              lo: "ບໍ່ສາມາດຕໍ່ສັນຍາໄດ້",
            }),
        "error"
      );
    } finally {
      setExtendingKey(null);
    }
  };

  const hasExpiredOrUrgent = counts.expired > 0 || counts.within7 > 0;

  const formatDaysBadge = (days: number) => {
    if (days < 0) {
      const overdue = Math.abs(days);
      return pickLang(lang, {
        th: `หมดอายุ ${overdue} วัน`,
        vi: `Quá hạn ${overdue} ngày`,
        en: `Expired ${overdue}d`,
        zh: `已逾期 ${overdue} 天`,
        lo: `ໝົດອາຍຸ ${overdue} ມື້`,
      });
    }
    if (days === 0) {
      return pickLang(lang, {
        th: "หมดอายุวันนี้",
        vi: "Hết hạn hôm nay",
        en: "Expires today",
        zh: "今日到期",
        lo: "ໝົດອາຍຸມື້ນີ້",
      });
    }
    return pickLang(lang, {
      th: `อีก ${days} วัน`,
      vi: `Còn ${days} ngày`,
      en: `${days}d left`,
      zh: `剩 ${days} 天`,
      lo: `ອີກ ${days} ມື້`,
    });
  };

  return (
    <div
      className={cn(
        "rounded-2xl border shadow-2xs overflow-hidden transition-colors",
        hasExpiredOrUrgent
          ? "border-rose-200/90 bg-rose-50/50"
          : "border-amber-200/90 bg-amber-50/50"
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={cn(
              "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
              hasExpiredOrUrgent
                ? "bg-rose-100 text-rose-700"
                : "bg-amber-100 text-amber-700"
            )}
          >
            {hasExpiredOrUrgent ? (
              <AlertTriangle className="h-4 w-4" />
            ) : (
              <CalendarClock className="h-4 w-4" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-slate-900">
                {pickLang(lang, {
                  th: "แจ้งเตือนสัญญาหอพักใกล้หมดอายุ",
                  vi: "Cảnh báo hợp đồng sắp hết hạn",
                  en: "Contract Expiry Alerts",
                  zh: "住宿合同到期提醒",
                  lo: "ແຈ້ງເຕືອນສັນຍາຫໍພັກໃກ້ໝົດອາຍຸ",
                })}
              </p>
              <Badge variant="slate">{items.length}</Badge>
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              {pickLang(lang, {
                th: "สมาชิกที่สัญญาหมดอายุแล้วหรือกำลังจะหมดภายใน 30 วัน",
                vi: "Thành viên có hợp đồng đã hết hạn hoặc sắp hết hạn trong 30 ngày",
                en: "Members whose contracts have expired or expire within 30 days",
                zh: "合同已到期或将在 30 天内到期的成员",
                lo: "ສະມາຊິກທີ່ສັນຍາໝົດອາຍຸແລ້ວ ຫຼື ຈະໝົດພາຍໃນ 30 ມື້",
              })}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {counts.expired > 0 && (
            <button
              type="button"
              onClick={() => {
                setExpanded(true);
                setActiveFilter((prev) => (prev === "expired" ? "all" : "expired"));
              }}
              className="focus:outline-none"
            >
              <Badge
                variant="rose"
                className={cn(
                  "cursor-pointer",
                  activeFilter === "expired" && "ring-2 ring-rose-400"
                )}
              >
                {pickLang(lang, {
                  th: `หมดอายุ ${counts.expired}`,
                  vi: `Hết hạn ${counts.expired}`,
                  en: `Expired ${counts.expired}`,
                  zh: `已到期 ${counts.expired}`,
                  lo: `ໝົດອາຍຸ ${counts.expired}`,
                })}
              </Badge>
            </button>
          )}
          {counts.within7 > 0 && (
            <button
              type="button"
              onClick={() => {
                setExpanded(true);
                setActiveFilter((prev) => (prev === "within7" ? "all" : "within7"));
              }}
              className="focus:outline-none"
            >
              <Badge
                variant="amber"
                className={cn(
                  "cursor-pointer",
                  activeFilter === "within7" && "ring-2 ring-amber-400"
                )}
              >
                {pickLang(lang, {
                  th: `≤7 วัน: ${counts.within7}`,
                  vi: `≤7 ngày: ${counts.within7}`,
                  en: `≤7d: ${counts.within7}`,
                  zh: `≤7天: ${counts.within7}`,
                  lo: `≤7 ມື້: ${counts.within7}`,
                })}
              </Badge>
            </button>
          )}
          {counts.within14 > 0 && (
            <button
              type="button"
              onClick={() => {
                setExpanded(true);
                setActiveFilter((prev) => (prev === "within14" ? "all" : "within14"));
              }}
              className="focus:outline-none"
            >
              <Badge
                variant="sky"
                className={cn(
                  "cursor-pointer",
                  activeFilter === "within14" && "ring-2 ring-sky-400"
                )}
              >
                {pickLang(lang, {
                  th: `≤14 วัน: ${counts.within14}`,
                  vi: `≤14 ngày: ${counts.within14}`,
                  en: `≤14d: ${counts.within14}`,
                  zh: `≤14天: ${counts.within14}`,
                  lo: `≤14 ມື້: ${counts.within14}`,
                })}
              </Badge>
            </button>
          )}
          {counts.within30 > 0 && (
            <button
              type="button"
              onClick={() => {
                setExpanded(true);
                setActiveFilter((prev) => (prev === "within30" ? "all" : "within30"));
              }}
              className="focus:outline-none"
            >
              <Badge
                variant="slate"
                className={cn(
                  "cursor-pointer",
                  activeFilter === "within30" && "ring-2 ring-slate-400"
                )}
              >
                {pickLang(lang, {
                  th: `≤30 วัน: ${counts.within30}`,
                  vi: `≤30 ngày: ${counts.within30}`,
                  en: `≤30d: ${counts.within30}`,
                  zh: `≤30天: ${counts.within30}`,
                  lo: `≤30 ມື້: ${counts.within30}`,
                })}
              </Badge>
            </button>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setExpanded((prev) => !prev)}
            className="bg-white"
          >
            {expanded ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                {pickLang(lang, {
                  th: "ซ่อนรายการ",
                  vi: "Thu gọn",
                  en: "Hide list",
                  zh: "收起列表",
                  lo: "ເຊື່ອງລາຍການ",
                })}
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                {pickLang(lang, {
                  th: "ดูรายการ",
                  vi: "Xem danh sách",
                  en: "View list",
                  zh: "查看列表",
                  lo: "ເບິ່ງລາຍການ",
                })}
              </>
            )}
          </Button>
        </div>
      </div>

      {expanded && (
        <div className="border-t border-slate-200/80 bg-white">
          {activeFilter !== "all" && (
            <div className="flex items-center justify-between px-4 py-2 bg-slate-50 border-b border-slate-100 text-xs text-slate-600">
              <span>
                {pickLang(lang, {
                  th: `กำลังแสดง ${visibleItems.length} จาก ${items.length} รายการ`,
                  vi: `Đang hiển thị ${visibleItems.length}/${items.length} mục`,
                  en: `Showing ${visibleItems.length} of ${items.length}`,
                  zh: `显示 ${visibleItems.length} / ${items.length} 项`,
                  lo: `ກຳລັງສະແດງ ${visibleItems.length} ຈາກ ${items.length} ລາຍການ`,
                })}
              </span>
              <button
                type="button"
                onClick={() => setActiveFilter("all")}
                className="font-medium text-navy-600 hover:underline"
              >
                {pickLang(lang, {
                  th: "แสดงทั้งหมด",
                  vi: "Hiện tất cả",
                  en: "Show all",
                  zh: "显示全部",
                  lo: "ສະແດງທັງໝົດ",
                })}
              </button>
            </div>
          )}

          <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {visibleItems.map((item) => {
              const badgeVariant =
                item.bucket === "expired"
                  ? "rose"
                  : item.bucket === "within7"
                  ? "amber"
                  : item.bucket === "within14"
                  ? "sky"
                  : "slate";
              const isBusy6 = extendingKey === `${item.member.id}:6`;
              const isBusy12 = extendingKey === `${item.member.id}:12`;
              const isAnyBusy = Boolean(extendingKey);

              return (
                <div
                  key={item.member.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 sm:px-5 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-slate-900 truncate">
                        {item.member.full_name}
                      </span>
                      <span className="text-xs font-mono text-slate-500">
                        {item.member.student_code}
                      </span>
                      {item.member.room?.room_number && (
                        <Badge variant="navy">
                          {pickLang(lang, {
                            th: `ห้อง ${item.member.room.room_number}`,
                            vi: `Phòng ${item.member.room.room_number}`,
                            en: `Room ${item.member.room.room_number}`,
                            zh: `${item.member.room.room_number} 室`,
                            lo: `ຫ້ອງ ${item.member.room.room_number}`,
                          })}
                        </Badge>
                      )}
                      <Badge variant={badgeVariant}>
                        {formatDaysBadge(item.daysRemaining)}
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-500">
                      {pickLang(lang, {
                        th: "วันหมดสัญญา",
                        vi: "Ngày hết hạn",
                        en: "Contract end",
                        zh: "合同到期日",
                        lo: "ວັນໝົດສັນຍາ",
                      })}
                      : {formatDate(item.endDateStr, lang)}
                    </p>
                  </div>

                  {canEdit && (
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isAnyBusy}
                        onClick={() => handleExtend(item, 6)}
                        className="h-8 text-xs"
                      >
                        <RefreshCw
                          className={cn(
                            "h-3 w-3",
                            isBusy6 && "animate-spin"
                          )}
                        />
                        {pickLang(lang, {
                          th: "ต่อ +6 เดือน",
                          vi: "Gia hạn +6 tháng",
                          en: "Extend +6m",
                          zh: "续期 +6个月",
                          lo: "ຕໍ່ +6 ເດືອນ",
                        })}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={isAnyBusy}
                        onClick={() => handleExtend(item, 12)}
                        className="h-8 text-xs"
                      >
                        <RefreshCw
                          className={cn(
                            "h-3 w-3",
                            isBusy12 && "animate-spin"
                          )}
                        />
                        {pickLang(lang, {
                          th: "ต่อ +1 ปี",
                          vi: "Gia hạn +1 năm",
                          en: "Extend +1y",
                          zh: "续期 +1年",
                          lo: "ຕໍ່ +1 ປີ",
                        })}
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
