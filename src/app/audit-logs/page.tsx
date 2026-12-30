"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, History, Search, ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/PageHeader";
import { Select } from "@/components/ui/select";
import { TableSkeleton } from "@/components/ui/TableSkeleton";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { pickLang, useI18n } from "@/lib/i18n";
import { listAuditLogs, type AuditLogEntry } from "@/services/priority3.service";
import { formatDateTime } from "@/lib/utils";

export default function AuditLogsPage() {
  const { t, lang } = useI18n();
  const { isAdminOrAbove, loading: authLoading } = useAuth();
  const { showToast } = useToast();

  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [missingTable, setMissingTable] = useState(false);
  const [search, setSearch] = useState("");
  const [entityFilter, setEntityFilter] = useState("all");

  const label = useCallback(
    (th: string, vi: string, en: string, zh = en, lo = th) =>
      pickLang(lang, { th, vi, en, zh, lo }),
    [lang]
  );

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listAuditLogs(200);
      setLogs(res.rows);
      setMissingTable(res.missingTable);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.common.errorGeneric, "error");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!authLoading && isAdminOrAbove) {
      loadLogs();
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [authLoading, isAdminOrAbove, loadLogs]);

  const entityTypes = useMemo(
    () => Array.from(new Set(logs.map((l) => l.entity_type))).sort(),
    [logs]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((l) => {
      if (entityFilter !== "all" && l.entity_type !== entityFilter) return false;
      if (!q) return true;
      return (
        l.summary.toLowerCase().includes(q) ||
        l.actor_name.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        l.entity_type.toLowerCase().includes(q)
      );
    });
  }, [logs, search, entityFilter]);

  return (
    <AppShell>
      <div className="space-y-6">
        <PageHeader
          title={label("ประวัติการใช้งาน (Audit Log)", "Nhật ký hệ thống (Audit Log)", "System Audit Log", "系统审计日志", "ປະຫວັດການນຳໃຊ້ (Audit Log)")}
          subtitle={label(
            "ตรวจสอบย้อนหลังว่า Admin / Staff คนไหนทำรายการอะไรและเมื่อไหร่",
            "Theo dõi lịch sử thao tác của Quản trị viên và Nhân viên",
            "Track administrative and staff actions across the dormitory system",
            "追踪管理员与工作人员的操作记录",
            "ກວດສອບຍ້ອນຫຼັງວ່າ Admin / Staff ຄົນໃດເຮັດລາຍການຫຍັງ"
          )}
          icon={<History className="h-5 w-5" />}
        />

        {!authLoading && !isAdminOrAbove ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 flex items-center gap-3 text-rose-800 text-sm">
            <ShieldCheck className="h-5 w-5 shrink-0" />
            <span>{t.common.noPermission}</span>
          </div>
        ) : (
          <>
            {missingTable && (
              <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-3">
                <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                <p className="text-xs sm:text-sm text-amber-900">
                  {label(
                    "กรุณารันไฟล์ supabase/migrations/20261231_priority3_features.sql ใน Supabase SQL Editor เพื่อเปิดใช้งาน Audit Log",
                    "Vui lòng chạy file supabase/migrations/20261231_priority3_features.sql trong Supabase SQL Editor",
                    "Please run supabase/migrations/20261231_priority3_features.sql in Supabase SQL Editor",
                    "请在 Supabase SQL Editor 运行 supabase/migrations/20261231_priority3_features.sql",
                    "ກະລຸນາລັນໄຟລ໌ supabase/migrations/20261231_priority3_features.sql ໃນ Supabase SQL Editor"
                  )}
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="relative sm:col-span-2">
                <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t.common.search}
                  className="pl-10"
                />
              </div>
              <Select
                value={entityFilter}
                onChange={(e) => setEntityFilter(e.target.value)}
              >
                <option value="all">{t.common.all}</option>
                {entityTypes.map((et) => (
                  <option key={et} value={et}>
                    {et}
                  </option>
                ))}
              </Select>
            </div>

            <div className="rounded-2xl border border-slate-200/90 bg-white shadow-2xs overflow-hidden">
              {loading ? (
                <TableSkeleton rows={6} cols={4} />
              ) : filtered.length === 0 ? (
                <EmptyState
                  icon={<History className="h-6 w-6" />}
                  title={t.common.noData}
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-3">{t.common.dateTime}</th>
                        <th className="px-4 py-3">{label("ผู้ดำเนินการ", "Người thực hiện", "Actor", "操作人", "ຜູ້ດຳເນີນການ")}</th>
                        <th className="px-4 py-3">{label("การกระทำ", "Hành động", "Action", "动作", "ການກະທຳ")}</th>
                        <th className="px-4 py-3">{label("รายละเอียด", "Chi tiết", "Summary", "详情", "ລາຍລະອຽດ")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filtered.map((entry) => (
                        <tr key={entry.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                            {formatDateTime(entry.created_at, lang)}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <p className="font-semibold text-slate-800 text-xs">
                              {entry.actor_name || "System"}
                            </p>
                            {entry.actor_role && (
                              <span className="text-[10px] text-slate-400">
                                {entry.actor_role}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <Badge variant="navy">{entry.action}</Badge>
                            <span className="ml-2 text-[11px] text-slate-400">
                              {entry.entity_type}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-700">
                            {entry.summary}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
