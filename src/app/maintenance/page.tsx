"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  Edit2,
  Loader2,
  Plus,
  Search,
  Trash2,
  Wrench,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { FilterBar } from "@/components/ui/FilterBar";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/Modal";
import { PageHeader } from "@/components/ui/PageHeader";
import { Select } from "@/components/ui/select";
import { StatCard } from "@/components/ui/StatCard";
import { CardGridSkeleton } from "@/components/ui/TableSkeleton";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { pickLang, useI18n } from "@/lib/i18n";
import {
  getCached,
  invalidateCache,
  setCached,
  subscribeDormSync,
} from "@/lib/cache";
import { formatDateTime } from "@/lib/utils";
import { listRooms } from "@/services";
import {
  createMaintenanceRequest,
  deleteMaintenanceRequest,
  isMissingMaintenanceTableError,
  listMaintenanceRequests,
  updateMaintenanceRequest,
  type MaintenanceCategory,
  type MaintenancePriority,
  type MaintenanceRequest,
  type MaintenanceStatus,
} from "@/services/maintenance.service";
import type { Room } from "@/types/database";

const CATEGORIES: MaintenanceCategory[] = [
  "plumbing",
  "electrical",
  "ac_fan",
  "furniture",
  "other",
];

const PRIORITIES: MaintenancePriority[] = ["low", "medium", "high"];

const STATUSES: MaintenanceStatus[] = [
  "pending",
  "in_progress",
  "resolved",
  "cancelled",
];

export default function MaintenancePage() {
  const { lang, t } = useI18n();
  const { user, profile, isStudent } = useAuth();
  const { showToast } = useToast();

  const L = useCallback(
    (th: string, vi: string, en: string, zh: string, lo: string) =>
      pickLang(lang, { th, vi, en, zh, lo }),
    [lang]
  );

  const cached = getCached<{
    requests: MaintenanceRequest[];
    rooms: Room[];
  }>("maintenance_page");

  const [requests, setRequests] = useState<MaintenanceRequest[]>(
    cached?.requests ?? []
  );
  const [rooms, setRooms] = useState<Room[]>(cached?.rooms ?? []);
  const [loading, setLoading] = useState(!cached);
  const [missingTable, setMissingTable] = useState(false);

  // Filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<MaintenanceStatus | "all">(
    "all"
  );
  const [categoryFilter, setCategoryFilter] = useState<
    MaintenanceCategory | "all"
  >("all");
  const [priorityFilter, setPriorityFilter] = useState<
    MaintenancePriority | "all"
  >("all");

  // Submit / Create modal or form state
  const [createOpen, setCreateOpen] = useState(false);
  const [fRoomId, setFRoomId] = useState("");
  const [fTitle, setFTitle] = useState("");
  const [fDescription, setFDescription] = useState("");
  const [fCategory, setFCategory] =
    useState<MaintenanceCategory>("plumbing");
  const [fPriority, setFPriority] = useState<MaintenancePriority>("medium");
  const [submitting, setSubmitting] = useState(false);

  // Staff/Admin update modal state
  const [editingReq, setEditingReq] = useState<MaintenanceRequest | null>(null);
  const [uStatus, setUStatus] = useState<MaintenanceStatus>("pending");
  const [uPriority, setUPriority] = useState<MaintenancePriority>("medium");
  const [uAdminNotes, setUAdminNotes] = useState("");
  const [updating, setUpdating] = useState(false);

  // Delete confirmation
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(
    async (force = false) => {
      if (force) invalidateCache("maintenance_page");
      if (!getCached("maintenance_page")) setLoading(true);
      setMissingTable(false);

      try {
        const [reqData, roomData] = await Promise.all([
          listMaintenanceRequests(
            isStudent && profile?.room_id
              ? { roomId: profile.room_id }
              : undefined
          ),
          isStudent ? Promise.resolve([] as Room[]) : listRooms(),
        ]);

        setRequests(reqData);
        setRooms(roomData);
        setCached("maintenance_page", { requests: reqData, rooms: roomData });
      } catch (err) {
        if (isMissingMaintenanceTableError(err)) {
          setMissingTable(true);
          setRequests([]);
        } else {
          showToast(
            err instanceof Error ? err.message : t.common.errorGeneric,
            "error"
          );
        }
      } finally {
        setLoading(false);
      }
    },
    [isStudent, profile?.room_id, showToast, t.common.errorGeneric]
  );

  useEffect(() => {
    loadData();
    const unsub = subscribeDormSync((topic) => {
      if (!topic || topic === "maintenance") {
        loadData(true);
      }
    });
    return unsub;
  }, [loadData]);

  // Labels
  const categoryLabel = useCallback(
    (cat: MaintenanceCategory) => {
      switch (cat) {
        case "plumbing":
          return L(
            "ประปา / ท่อน้ำ",
            "Nước / Ống nước",
            "Plumbing",
            "水暖管道",
            "ປະປາ / ທໍ່ນໍ້າ"
          );
        case "electrical":
          return L(
            "ไฟฟ้า / แสงสว่าง",
            "Điện / Chiếu sáng",
            "Electrical",
            "电路照明",
            "ໄຟຟ້າ / ແສງສະຫວ່າງ"
          );
        case "ac_fan":
          return L(
            "แอร์ / พัดลม",
            "Điều hòa / Quạt",
            "AC & Fan",
            "空调风扇",
            "ແອ / ພັດລົມ"
          );
        case "furniture":
          return L(
            "เฟอร์นิเจอร์ / ประตู",
            "Nội thất / Cửa",
            "Furniture",
            "家具门窗",
            "ເຟີນິເຈີ / ປະຕູ"
          );
        case "other":
          return L("อื่นๆ", "Khác", "Other", "其他", "ອື່ນໆ");
      }
    },
    [L]
  );

  const priorityLabel = useCallback(
    (p: MaintenancePriority) => {
      switch (p) {
        case "low":
          return L("ต่ำ", "Thấp", "Low", "低", "ຕໍ່າ");
        case "medium":
          return L("ปานกลาง", "Trung bình", "Medium", "中", "ປານກາງ");
        case "high":
          return L("ด่วน / สูง", "Cao / Khẩn", "High", "高 / 紧急", "ດ່ວນ / ສູງ");
      }
    },
    [L]
  );

  const statusLabel = useCallback(
    (s: MaintenanceStatus) => {
      switch (s) {
        case "pending":
          return L("รอดำเนินการ", "Chờ xử lý", "Pending", "待处理", "ລໍຖ້າດຳເນີນການ");
        case "in_progress":
          return L("กำลังซ่อม", "Đang sửa", "In Progress", "维修中", "ກຳລັງສ້ອມແປງ");
        case "resolved":
          return L("ซ่อมเสร็จแล้ว", "Đã hoàn thành", "Resolved", "已解决", "ສ້ອມແປງແລ້ວ");
        case "cancelled":
          return L("ยกเลิก", "Đã hủy", "Cancelled", "已取消", "ຍົກເລີກ");
      }
    },
    [L]
  );

  const priorityBadge = (p: MaintenancePriority) => {
    switch (p) {
      case "high":
        return <Badge variant="rose">{priorityLabel(p)}</Badge>;
      case "medium":
        return <Badge variant="amber">{priorityLabel(p)}</Badge>;
      case "low":
        return <Badge variant="slate">{priorityLabel(p)}</Badge>;
    }
  };

  const statusBadge = (s: MaintenanceStatus) => {
    switch (s) {
      case "pending":
        return <Badge variant="amber">{statusLabel(s)}</Badge>;
      case "in_progress":
        return <Badge variant="sky">{statusLabel(s)}</Badge>;
      case "resolved":
        return <Badge variant="emerald">{statusLabel(s)}</Badge>;
      case "cancelled":
        return <Badge variant="slate">{statusLabel(s)}</Badge>;
    }
  };

  // Filtered list
  const filteredRequests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (categoryFilter !== "all" && r.category !== categoryFilter) return false;
      if (priorityFilter !== "all" && r.priority !== priorityFilter) return false;
      if (!q) return true;
      const roomNum = r.room?.room_number?.toLowerCase() ?? "";
      const buildingName = r.room?.building?.name?.toLowerCase() ?? "";
      const reporterName = r.reporter?.full_name?.toLowerCase() ?? "";
      return (
        r.title.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        roomNum.includes(q) ||
        buildingName.includes(q) ||
        reporterName.includes(q)
      );
    });
  }, [requests, search, statusFilter, categoryFilter, priorityFilter]);

  const counts = useMemo(() => {
    let pending = 0;
    let inProgress = 0;
    let resolved = 0;
    for (const r of requests) {
      if (r.status === "pending") pending++;
      else if (r.status === "in_progress") inProgress++;
      else if (r.status === "resolved") resolved++;
    }
    return {
      total: requests.length,
      pending,
      inProgress,
      resolved,
    };
  }, [requests]);

  const hasActiveFilters =
    search.trim() !== "" ||
    statusFilter !== "all" ||
    categoryFilter !== "all" ||
    priorityFilter !== "all";

  const resetFilters = () => {
    setSearch("");
    setStatusFilter("all");
    setCategoryFilter("all");
    setPriorityFilter("all");
  };

  const resetCreateForm = () => {
    setFTitle("");
    setFDescription("");
    setFCategory("plumbing");
    setFPriority("medium");
    if (!isStudent && rooms.length > 0) {
      setFRoomId(rooms[0].id);
    }
  };

  const handleOpenCreate = () => {
    resetCreateForm();
    setCreateOpen(true);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetRoomId = isStudent ? profile?.room_id ?? "" : fRoomId;
    if (!targetRoomId) {
      showToast(
        L(
          "กรุณาเลือกห้อง",
          "Vui lòng chọn phòng",
          "Please select a room",
          "请选择房间",
          "ກະລຸນາເລືອກຫ້ອງ"
        ),
        "error"
      );
      return;
    }
    if (!fTitle.trim()) {
      showToast(
        L(
          "กรุณาระบุหัวข้อปัญหา",
          "Vui lòng nhập tiêu đề sự cố",
          "Please enter an issue title",
          "请输入报修标题",
          "ກະລຸນາລະບຸຫົວຂໍ້ບັນຫາ"
        ),
        "error"
      );
      return;
    }

    setSubmitting(true);
    try {
      await createMaintenanceRequest({
        room_id: targetRoomId,
        reported_by: user?.id ?? null,
        title: fTitle.trim(),
        description: fDescription.trim(),
        category: fCategory,
        priority: fPriority,
      });
      showToast(
        L(
          "ส่งแจ้งซ่อมเรียบร้อยแล้ว",
          "Đã gửi yêu cầu sửa chữa",
          "Maintenance request submitted",
          "报修申请已提交",
          "ສົ່ງແຈ້ງສ້ອມແປງສຳເລັດແລ້ວ"
        ),
        "success"
      );
      resetCreateForm();
      setCreateOpen(false);
      await loadData(true);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : t.common.errorGeneric,
        "error"
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openEditModal = (req: MaintenanceRequest) => {
    setEditingReq(req);
    setUStatus(req.status);
    setUPriority(req.priority);
    setUAdminNotes(req.admin_notes ?? "");
  };

  const handleUpdateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingReq) return;
    setUpdating(true);
    try {
      await updateMaintenanceRequest(editingReq.id, {
        status: uStatus,
        priority: uPriority,
        admin_notes: uAdminNotes.trim() || null,
      });
      showToast(
        L(
          "อัปเดตสถานะเรียบร้อยแล้ว",
          "Đã cập nhật trạng thái",
          "Request updated",
          "报修状态已更新",
          "ອັບເດດສະຖານະສຳເລັດແລ້ວ"
        ),
        "success"
      );
      setEditingReq(null);
      await loadData(true);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : t.common.errorGeneric,
        "error"
      );
    } finally {
      setUpdating(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingId) return;
    setDeleting(true);
    try {
      await deleteMaintenanceRequest(deletingId);
      showToast(
        L(
          "ลบรายการแจ้งซ่อมแล้ว",
          "Đã xóa yêu cầu sửa chữa",
          "Request deleted",
          "报修记录已删除",
          "ລຶບລາຍການແຈ້ງສ້ອມແປງແລ້ວ"
        ),
        "success"
      );
      setDeletingId(null);
      await loadData(true);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : t.common.errorGeneric,
        "error"
      );
    } finally {
      setDeleting(false);
    }
  };

  const pageTitle = L(
    "แจ้งซ่อมบำรุง",
    "Yêu cầu sửa chữa",
    "Maintenance Requests",
    "报修管理",
    "ແຈ້ງສ້ອມແປງ"
  );

  const pageSubtitle = isStudent
    ? L(
        "แจ้งปัญหาอุปกรณ์หรือสิ่งอำนวยความสะดวกในห้องของคุณและติดตามสถานะ",
        "Báo cáo sự cố trong phòng của bạn và theo dõi tiến độ xử lý",
        "Report room issues and track repair progress",
        "提交房间报修申请并追踪处理进度",
        "ແຈ້ງບັນຫາພາຍໃນຫ້ອງຂອງທ່ານ ແລະ ຕິດຕາມສະຖານະ"
      )
    : L(
        "คิวงานแจ้งซ่อมจากนักศึกษา จัดการสถานะ ความเร่งด่วน และบันทึกการซ่อม",
        "Hàng đợi yêu cầu sửa chữa từ sinh viên, cập nhật trạng thái và ghi chú",
        "Manage student repair queue, priorities, and resolution notes",
        "管理学生报修队列、优先级与处理备注",
        "ຄິວງານແຈ້ງສ້ອມແປງຈາກນັກສຶກສາ ຈັດການສະຖານະ ແລະ ບັນທຶກການສ້ອມ"
      );

  return (
    <AppShell>
      <div className="space-y-6">
        <PageHeader
          title={pageTitle}
          subtitle={pageSubtitle}
          icon={<Wrench className="h-5 w-5" />}
          actions={
            !missingTable && (!isStudent || Boolean(profile?.room_id)) ? (
              <Button onClick={handleOpenCreate} className="gap-1.5">
                <Plus className="h-4 w-4" />
                {L(
                  "แจ้งซ่อมใหม่",
                  "Gửi yêu cầu mới",
                  "New Request",
                  "新建报修",
                  "ແຈ້ງສ້ອມແປງໃໝ່"
                )}
              </Button>
            ) : undefined
          }
        />

        {/* Friendly Migration Banner if table is not yet created */}
        {missingTable && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 shadow-2xs">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="space-y-1.5 text-sm">
                <h3 className="font-bold text-amber-900">
                  {L(
                    "ยังไม่ได้สร้างตาราง maintenance_requests ในฐานข้อมูล",
                    "Bảng maintenance_requests chưa được tạo trong cơ sở dữ liệu",
                    "Database table maintenance_requests is not created yet",
                    "数据库中尚未创建 maintenance_requests 表",
                    "ຍັງບໍ່ທັນໄດ້ສ້າງຕາຕະລາງ maintenance_requests ໃນຖານຂໍ້ມູນ"
                  )}
                </h3>
                <p className="text-amber-800/90 leading-relaxed">
                  {L(
                    "กรุณารันไฟล์ migration 20261205_maintenance_requests.sql ใน Supabase SQL Editor เพื่อเปิดใช้งานระบบแจ้งซ่อมออนไลน์",
                    "Vui lòng chạy tệp migration 20261205_maintenance_requests.sql trong Supabase SQL Editor để kích hoạt tính năng sửa chữa.",
                    "Please run supabase/migrations/20261205_maintenance_requests.sql in your Supabase SQL Editor to enable online maintenance requests.",
                    "请在 Supabase SQL Editor 中运行 supabase/migrations/20261205_maintenance_requests.sql 以启用在线报修功能。",
                    "ກະລຸນາຣັນໄຟລ໌ migration 20261205_maintenance_requests.sql ໃນ Supabase SQL Editor ເພື່ອເປີດໃຊ້ງານລະບົບແຈ້ງສ້ອມແປງ."
                  )}
                </p>
                <div className="pt-1">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => loadData(true)}
                  >
                    {L(
                      "ลองโหลดอีกครั้ง",
                      "Thử tải lại",
                      "Retry",
                      "重试",
                      "ລອງໂຫຼດໃໝ່"
                    )}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Student without assigned room */}
        {!missingTable && isStudent && !profile?.room_id && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
            <EmptyState
              icon={<Building2 className="h-6 w-6" />}
              title={t.studentPortal.noRoomAssigned}
            />
          </div>
        )}

        {/* Main Content */}
        {!missingTable && (!isStudent || Boolean(profile?.room_id)) && (
          <>
            {/* Summary Stat Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <StatCard
                label={L("ทั้งหมด", "Tổng cộng", "Total", "全部", "ທັງໝົດ")}
                value={counts.total}
                icon={<Wrench className="h-4 w-4" />}
                tone="navy"
                active={statusFilter === "all"}
                onClick={() => setStatusFilter("all")}
              />
              <StatCard
                label={statusLabel("pending")}
                value={counts.pending}
                icon={<Clock className="h-4 w-4" />}
                tone="amber"
                active={statusFilter === "pending"}
                onClick={() => setStatusFilter("pending")}
              />
              <StatCard
                label={statusLabel("in_progress")}
                value={counts.inProgress}
                icon={<Wrench className="h-4 w-4" />}
                tone="sky"
                active={statusFilter === "in_progress"}
                onClick={() => setStatusFilter("in_progress")}
              />
              <StatCard
                label={statusLabel("resolved")}
                value={counts.resolved}
                icon={<CheckCircle2 className="h-4 w-4" />}
                tone="emerald"
                active={statusFilter === "resolved"}
                onClick={() => setStatusFilter("resolved")}
              />
            </div>

            {/* Filter Bar */}
            <FilterBar
              hasActiveFilters={hasActiveFilters}
              onReset={resetFilters}
              resetLabel={L(
                "ล้างตัวกรอง",
                "Xóa bộ lọc",
                "Reset filters",
                "重置筛选",
                "ລ້າງຕົວກອງ"
              )}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={L(
                      "ค้นหาห้อง, หัวข้อ, รายละเอียด...",
                      "Tìm phòng, tiêu đề, mô tả...",
                      "Search room, title, details...",
                      "搜索房间、标题、描述...",
                      "ຄົ້ນຫາຫ້ອງ, ຫົວຂໍ້, ລາຍລະອຽດ..."
                    )}
                    className="pl-9"
                  />
                </div>

                <Select
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(
                      e.target.value as MaintenanceStatus | "all"
                    )
                  }
                >
                  <option value="all">
                    {L(
                      "ทุกสถานะ",
                      "Tất cả trạng thái",
                      "All Statuses",
                      "所有状态",
                      "ທຸກສະຖານະ"
                    )}
                  </option>
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {statusLabel(s)}
                    </option>
                  ))}
                </Select>

                <Select
                  value={categoryFilter}
                  onChange={(e) =>
                    setCategoryFilter(
                      e.target.value as MaintenanceCategory | "all"
                    )
                  }
                >
                  <option value="all">
                    {L(
                      "ทุกหมวดหมู่",
                      "Tất cả hạng mục",
                      "All Categories",
                      "所有类别",
                      "ທຸກໝວດໝູ່"
                    )}
                  </option>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {categoryLabel(c)}
                    </option>
                  ))}
                </Select>

                <Select
                  value={priorityFilter}
                  onChange={(e) =>
                    setPriorityFilter(
                      e.target.value as MaintenancePriority | "all"
                    )
                  }
                >
                  <option value="all">
                    {L(
                      "ทุกระดับความเร่งด่วน",
                      "Tất cả mức độ",
                      "All Priorities",
                      "所有优先级",
                      "ທຸກລະດັບຄວາມດ່ວນ"
                    )}
                  </option>
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {priorityLabel(p)}
                    </option>
                  ))}
                </Select>
              </div>
            </FilterBar>

            {/* Request List */}
            {loading ? (
              <CardGridSkeleton />
            ) : filteredRequests.length === 0 ? (
              <div className="rounded-2xl border border-slate-200/90 bg-white p-8">
                <EmptyState
                  icon={<Wrench className="h-6 w-6" />}
                  title={L(
                    "ยังไม่มีรายการแจ้งซ่อม",
                    "Chưa có yêu cầu sửa chữa nào",
                    "No maintenance requests found",
                    "暂无报修记录",
                    "ຍັງບໍ່ມີລາຍການແຈ້ງສ້ອມແປງ"
                  )}
                  description={
                    isStudent
                      ? L(
                          "กดปุ่ม 'แจ้งซ่อมใหม่' ด้านบนเพื่อส่งคำขอซ่อมแซมสำหรับห้องของคุณ",
                          "Nhấn 'Gửi yêu cầu mới' ở trên để báo cáo sự cố trong phòng của bạn",
                          "Click 'New Request' above to submit a repair request for your room.",
                          "点击上方“新建报修”为您的房间提交维修申请。",
                          "ກົດປຸ່ມ 'ແຈ້ງສ້ອມແປງໃໝ່' ດ້ານເທິງເພື່ອສົ່ງຄຳຂໍສ້ອມແປງ"
                        )
                      : undefined
                  }
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredRequests.map((req) => (
                  <div
                    key={req.id}
                    className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="navy">
                              {req.room?.building?.code
                                ? `${req.room.building.code} · `
                                : ""}
                              {req.room?.room_number ?? t.common.room}
                            </Badge>
                            <Badge variant="purple">
                              {categoryLabel(req.category)}
                            </Badge>
                            {priorityBadge(req.priority)}
                          </div>
                          <h3 className="text-base font-bold text-slate-900 pt-1">
                            {req.title}
                          </h3>
                        </div>
                        <div className="shrink-0">{statusBadge(req.status)}</div>
                      </div>

                      {req.description && (
                        <p className="text-sm text-slate-600 whitespace-pre-line leading-relaxed">
                          {req.description}
                        </p>
                      )}

                      {req.admin_notes && (
                        <div className="rounded-xl border border-navy-100 bg-navy-50/50 px-3.5 py-2.5 text-xs text-slate-700">
                          <span className="font-semibold text-navy-800">
                            {L(
                              "หมายเหตุเจ้าหน้าที่:",
                              "Ghi chú quản lý:",
                              "Staff note:",
                              "管理员备注:",
                              "ໝາຍເຫດເຈົ້າໜ້າທີ່:"
                            )}{" "}
                          </span>
                          {req.admin_notes}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 text-xs text-slate-500">
                      <div className="space-y-0.5">
                        {req.reporter?.full_name && (
                          <p className="font-medium text-slate-700">
                            {L("ผู้แจ้ง:", "Người báo:", "Reported by:", "报修人:", "ຜູ້ແຈ້ງ:")}{" "}
                            {req.reporter.full_name}
                          </p>
                        )}
                        <p>{formatDateTime(req.created_at, lang)}</p>
                      </div>

                      {!isStudent && (
                        <div className="flex items-center gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => openEditModal(req)}
                            className="gap-1"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                            {L(
                              "อัปเดต",
                              "Cập nhật",
                              "Update",
                              "更新",
                              "ອັບເດດ"
                            )}
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setDeletingId(req.id)}
                            className="text-rose-600 hover:bg-rose-50 hover:text-rose-700 border-rose-200"
                            aria-label={t.common.delete}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* Create Maintenance Request Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={L(
          "ส่งคำขอแจ้งซ่อม",
          "Gửi yêu cầu sửa chữa",
          "Submit Maintenance Request",
          "提交报修申请",
          "ສົ່ງຄຳຂໍແຈ້ງສ້ອມແປງ"
        )}
        maxWidth="md"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          {!isStudent && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                {t.common.room} *
              </label>
              <Select
                value={fRoomId}
                onChange={(e) => setFRoomId(e.target.value)}
                required
              >
                <option value="">
                  {L(
                    "-- เลือกห้อง --",
                    "-- Chọn phòng --",
                    "-- Select room --",
                    "-- 选择房间 --",
                    "-- ເລືອກຫ້ອງ --"
                  )}
                </option>
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.building?.code ? `${r.building.code} - ` : ""}
                    {r.room_number}
                  </option>
                ))}
              </Select>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              {L(
                "หัวข้อปัญหา",
                "Tiêu đề sự cố",
                "Issue Title",
                "问题标题",
                "ຫົວຂໍ້ບັນຫາ"
              )}{" "}
              *
            </label>
            <Input
              value={fTitle}
              onChange={(e) => setFTitle(e.target.value)}
              placeholder={L(
                "เช่น ก๊อกน้ำรั่ว, แอร์ไม่เย็น, หลอดไฟเสีย",
                "VD: Vòi nước rò rỉ, điều hòa không mát, hỏng bóng đèn",
                "e.g. Leaking faucet, AC not cooling, broken light",
                "例如：水龙头漏水、空调不制冷、灯泡坏了",
                "ຕົວຢ່າງ: ກ໊ອກນໍ້າຮົ່ວ, ແອບໍ່ເຢັນ, ດອກໄຟເສຍ"
              )}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                {L("หมวดหมู่", "Hạng mục", "Category", "类别", "ໝວດໝູ່")}
              </label>
              <Select
                value={fCategory}
                onChange={(e) =>
                  setFCategory(e.target.value as MaintenanceCategory)
                }
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {categoryLabel(c)}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                {L(
                  "ความเร่งด่วน",
                  "Mức độ ưu tiên",
                  "Priority",
                  "优先级",
                  "ຄວາມດ່ວນ"
                )}
              </label>
              <Select
                value={fPriority}
                onChange={(e) =>
                  setFPriority(e.target.value as MaintenancePriority)
                }
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {priorityLabel(p)}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              {L(
                "รายละเอียดเพิ่มเติม",
                "Mô tả chi tiết",
                "Description",
                "详细描述",
                "ລາຍລະອຽດເພີ່ມເຕີມ"
              )}
            </label>
            <textarea
              value={fDescription}
              onChange={(e) => setFDescription(e.target.value)}
              rows={4}
              placeholder={L(
                "อธิบายอาการหรือตำแหน่งที่พบปัญหา...",
                "Mô tả tình trạng hoặc vị trí hư hỏng...",
                "Describe the issue and exact location...",
                "请描述具体情况或损坏位置...",
                "ອະທິບາຍອາການ ຫຼື ຕຳແໜ່ງທີ່ພົບບັນຫາ..."
              )}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-navy-500 focus:outline-none focus:ring-2 focus:ring-navy-500/20"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCreateOpen(false)}
              disabled={submitting}
            >
              {t.common.cancel}
            </Button>
            <Button type="submit" disabled={submitting} className="gap-1.5">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {L(
                "ส่งแจ้งซ่อม",
                "Gửi yêu cầu",
                "Submit Request",
                "提交报修",
                "ສົ່ງແຈ້ງສ້ອມແປງ"
              )}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Staff / Admin Update Modal */}
      <Modal
        open={Boolean(editingReq)}
        onClose={() => setEditingReq(null)}
        title={L(
          "อัปเดตสถานะการซ่อม",
          "Cập nhật trạng thái sửa chữa",
          "Update Maintenance Request",
          "更新报修状态",
          "ອັບເດດສະຖານະການສ້ອມແປງ"
        )}
        subtitle={
          editingReq
            ? `${editingReq.room?.room_number ?? ""} · ${editingReq.title}`
            : undefined
        }
        maxWidth="md"
      >
        <form onSubmit={handleUpdateSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                {t.common.status}
              </label>
              <Select
                value={uStatus}
                onChange={(e) =>
                  setUStatus(e.target.value as MaintenanceStatus)
                }
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {statusLabel(s)}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                {L(
                  "ความเร่งด่วน",
                  "Mức độ ưu tiên",
                  "Priority",
                  "优先级",
                  "ຄວາມດ່ວນ"
                )}
              </label>
              <Select
                value={uPriority}
                onChange={(e) =>
                  setUPriority(e.target.value as MaintenancePriority)
                }
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {priorityLabel(p)}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              {L(
                "หมายเหตุจากเจ้าหน้าที่ / ช่าง",
                "Ghi chú của quản lý / kỹ thuật viên",
                "Staff / Technician Notes",
                "管理员 / 维修备注",
                "ໝາຍເຫດຈາກເຈົ້າໜ້າທີ່ / ຊ່າງ"
              )}
            </label>
            <textarea
              value={uAdminNotes}
              onChange={(e) => setUAdminNotes(e.target.value)}
              rows={3}
              placeholder={L(
                "ระบุกำหนดการซ่อม หรือรายละเอียดการแก้ไข...",
                "Nhập lịch sửa chữa hoặc chi tiết xử lý...",
                "Add repair schedule or resolution details...",
                "填写维修安排或处理详情...",
                "ລະບຸກຳນົດການສ້ອມ ຫຼື ລາຍລະອຽດການແກ້ໄຂ..."
              )}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-navy-500 focus:outline-none focus:ring-2 focus:ring-navy-500/20"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditingReq(null)}
              disabled={updating}
            >
              {t.common.cancel}
            </Button>
            <Button type="submit" disabled={updating} className="gap-1.5">
              {updating && <Loader2 className="h-4 w-4 animate-spin" />}
              {t.common.save}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deletingId)}
        onClose={() => setDeletingId(null)}
        onConfirm={handleDelete}
        loading={deleting}
      />
    </AppShell>
  );
}
