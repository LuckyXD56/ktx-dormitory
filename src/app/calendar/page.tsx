"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  Clock,
  Edit2,
  MapPin,
  Plus,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/Modal";
import { PageHeader } from "@/components/ui/PageHeader";
import { Select } from "@/components/ui/select";
import { CardGridSkeleton } from "@/components/ui/TableSkeleton";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { pickLang, useI18n } from "@/lib/i18n";
import { listBuildings, listRooms } from "@/services";
import {
  createDormEvent,
  deleteDormEvent,
  listDormEvents,
  updateDormEvent,
  writeAuditLog,
  type DormEvent,
  type DormEventType,
} from "@/services/priority3.service";
import { formatDate, getTodayYYYYMMDD } from "@/lib/utils";
import type { Building, Room } from "@/types/database";

const EVENT_TYPES: DormEventType[] = [
  "inspection",
  "cleaning",
  "holiday",
  "meeting",
  "activity",
  "other",
];

export default function CalendarPage() {
  const { t, lang } = useI18n();
  const { user, profile, role, isAdminOrAbove, isStudent } = useAuth();
  const { showToast } = useToast();

  const [events, setEvents] = useState<DormEvent[]>([]);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [missingTable, setMissingTable] = useState(false);
  const [typeFilter, setTypeFilter] = useState<string>("all");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DormEvent | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [eventType, setEventType] = useState<DormEventType>("activity");
  const [eventDate, setEventDate] = useState(getTodayYYYYMMDD());
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("11:00");
  const [location, setLocation] = useState("");
  const [scope, setScope] = useState<"all" | "building" | "room">("all");
  const [buildingId, setBuildingId] = useState("");
  const [roomId, setRoomId] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<DormEvent | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const label = useCallback(
    (th: string, vi: string, en: string, zh = en, lo = th) =>
      pickLang(lang, { th, vi, en, zh, lo }),
    [lang]
  );

  const eventTypeLabel = (et: DormEventType) => {
    switch (et) {
      case "inspection":
        return label("ตรวจห้อง", "Kiểm tra phòng", "Inspection", "查房", "ກວດຫ້ອງ");
      case "cleaning":
        return label("ทำความสะอาดใหญ่", "Tổng vệ sinh", "Cleaning", "大扫除", "ທຳຄວາມສະອາດໃຫຍ່");
      case "holiday":
        return label("วันหยุด", "Ngày nghỉ", "Holiday", "节假日", "ວັນພັກ");
      case "meeting":
        return label("ประชุม", "Họp", "Meeting", "会议", "ປະຊຸມ");
      case "activity":
        return label("กิจกรรม", "Hoạt động", "Activity", "活动", "ກິດຈະກຳ");
      default:
        return label("อื่นๆ", "Khác", "Other", "其他", "ອື່ນໆ");
    }
  };

  const eventTypeBadge = (et: DormEventType) => {
    switch (et) {
      case "inspection":
        return <Badge variant="amber">{eventTypeLabel(et)}</Badge>;
      case "cleaning":
        return <Badge variant="emerald">{eventTypeLabel(et)}</Badge>;
      case "holiday":
        return <Badge variant="rose">{eventTypeLabel(et)}</Badge>;
      case "meeting":
        return <Badge variant="navy">{eventTypeLabel(et)}</Badge>;
      case "activity":
        return <Badge variant="sky">{eventTypeLabel(et)}</Badge>;
      default:
        return <Badge variant="slate">{eventTypeLabel(et)}</Badge>;
    }
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const evRes = await listDormEvents();
      setEvents(evRes.rows);
      setMissingTable(evRes.missingTable);
      if (!isStudent) {
        const [bData, rData] = await Promise.all([listBuildings(), listRooms()]);
        setBuildings(bData);
        setRooms(rData);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.common.errorGeneric, "error");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isStudent]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredEvents = useMemo(() => {
    return events.filter((e) => typeFilter === "all" || e.event_type === typeFilter);
  }, [events, typeFilter]);

  const openCreate = () => {
    setEditing(null);
    setTitle("");
    setDescription("");
    setEventType("activity");
    setEventDate(getTodayYYYYMMDD());
    setStartTime("09:00");
    setEndTime("11:00");
    setLocation("");
    setScope("all");
    setBuildingId("");
    setRoomId("");
    setModalOpen(true);
  };

  const openEdit = (ev: DormEvent) => {
    setEditing(ev);
    setTitle(ev.title);
    setDescription(ev.description);
    setEventType(ev.event_type);
    setEventDate(ev.event_date);
    setStartTime(ev.start_time);
    setEndTime(ev.end_time);
    setLocation(ev.location);
    setScope(ev.target_scope);
    setBuildingId(ev.target_building_id ?? "");
    setRoomId(ev.target_room_id ?? "");
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        event_type: eventType,
        event_date: eventDate,
        start_time: startTime.trim(),
        end_time: endTime.trim(),
        location: location.trim(),
        target_scope: scope,
        target_building_id: scope === "building" && buildingId ? buildingId : null,
        target_room_id: scope === "room" && roomId ? roomId : null,
      };
      if (editing) {
        await updateDormEvent(editing.id, payload);
        await writeAuditLog({
          actor_id: user?.id ?? null,
          actor_name: profile?.full_name ?? "",
          actor_role: role,
          action: "update_event",
          entity_type: "dorm_event",
          entity_id: editing.id,
          summary: `Updated calendar event: ${payload.title}`,
        });
      } else {
        await createDormEvent({ ...payload, created_by: user?.id ?? null });
        await writeAuditLog({
          actor_id: user?.id ?? null,
          actor_name: profile?.full_name ?? "",
          actor_role: role,
          action: "create_event",
          entity_type: "dorm_event",
          summary: `Created calendar event: ${payload.title}`,
        });
      }
      showToast(t.common.successSave, "success");
      setModalOpen(false);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.common.errorGeneric, "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setIsDeleting(true);
    try {
      await deleteDormEvent(deleting.id);
      await writeAuditLog({
        actor_id: user?.id ?? null,
        actor_name: profile?.full_name ?? "",
        actor_role: role,
        action: "delete_event",
        entity_type: "dorm_event",
        entity_id: deleting.id,
        summary: `Deleted calendar event: ${deleting.title}`,
      });
      showToast(t.common.successDelete, "success");
      setDeleting(null);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.common.errorGeneric, "error");
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <PageHeader
          title={label("ปฏิทินกิจกรรมหอพัก", "Lịch hoạt động KTX", "Dormitory Calendar", "宿舍活动日历", "ປະຕິທິນກິດຈະກຳຫໍພັກ")}
          subtitle={label(
            "ตารางตรวจห้อง ทำความสะอาดใหญ่ ประชุม และวันหยุดประจำหอพัก",
            "Lịch kiểm tra phòng, tổng vệ sinh, họp và ngày nghỉ ký túc xá",
            "Schedule of inspections, cleaning days, meetings, and holidays",
            "查房、大扫除、会议与节假日日程",
            "ຕາຕະລາງກວດຫ້ອງ ທຳຄວາມສະອາດໃຫຍ່ ປະຊຸມ ແລະ ວັນພັກ"
          )}
          icon={<CalendarIcon className="h-5 w-5" />}
          actions={
            !isStudent && !missingTable ? (
              <Button type="button" onClick={openCreate} className="gap-1.5">
                <Plus className="h-4 w-4" />
                {label("เพิ่มกิจกรรม", "Thêm sự kiện", "Add Event", "添加活动", "ເພີ່ມກິດຈະກຳ")}
              </Button>
            ) : null
          }
        />

        {missingTable && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <p className="text-xs sm:text-sm text-amber-900">
              {label(
                "กรุณารันไฟล์ supabase/migrations/20261231_priority3_features.sql ใน Supabase SQL Editor เพื่อเปิดใช้งานปฏิทินกิจกรรม",
                "Vui lòng chạy file supabase/migrations/20261231_priority3_features.sql trong Supabase SQL Editor",
                "Please run supabase/migrations/20261231_priority3_features.sql in Supabase SQL Editor",
                "请在 Supabase SQL Editor 运行 supabase/migrations/20261231_priority3_features.sql",
                "ກະລຸນາລັນໄຟລ໌ supabase/migrations/20261231_priority3_features.sql ໃນ Supabase SQL Editor"
              )}
            </p>
          </div>
        )}

        {/* Filter Chips */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTypeFilter("all")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              typeFilter === "all"
                ? "bg-primary text-white"
                : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
            }`}
          >
            {t.common.all} ({events.length})
          </button>
          {EVENT_TYPES.map((et) => (
            <button
              key={et}
              type="button"
              onClick={() => setTypeFilter(et)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                typeFilter === et
                  ? "bg-primary text-white"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              {eventTypeLabel(et)}
            </button>
          ))}
        </div>

        {loading ? (
          <CardGridSkeleton count={6} />
        ) : filteredEvents.length === 0 ? (
          <EmptyState
            icon={<CalendarIcon className="h-6 w-6" />}
            title={t.common.noData}
            action={
              !isStudent && !missingTable ? (
                <Button type="button" size="sm" onClick={openCreate}>
                  <Plus className="h-4 w-4" />
                  {label("เพิ่มกิจกรรม", "Thêm sự kiện", "Add Event", "添加活动", "ເພີ່ມກິດຈະກຳ")}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredEvents.map((ev) => (
              <div
                key={ev.id}
                className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs flex flex-col justify-between gap-3"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    {eventTypeBadge(ev.event_type)}
                    <span className="text-xs font-bold text-navy-700 bg-navy-50 px-2.5 py-1 rounded-lg">
                      {formatDate(ev.event_date, lang)}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900">
                    {ev.title}
                  </h3>
                  {ev.description && (
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {ev.description}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-3 text-xs text-slate-500 pt-1">
                    {(ev.start_time || ev.end_time) && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {ev.start_time}
                        {ev.end_time ? ` - ${ev.end_time}` : ""}
                      </span>
                    )}
                    {ev.location && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        {ev.location}
                      </span>
                    )}
                  </div>
                </div>
                {isAdminOrAbove && (
                  <div className="flex items-center justify-end gap-1.5 pt-3 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => openEdit(ev)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-navy-700"
                    >
                      <Edit2 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleting(ev)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editing
            ? label("แก้ไขกิจกรรม", "Sửa sự kiện", "Edit Event", "编辑活动", "ແກ້ໄຂກິດຈະກຳ")
            : label("เพิ่มกิจกรรมใหม่", "Thêm sự kiện mới", "New Event", "新建活动", "ເພີ່ມກິດຈະກຳໃໝ່")
        }
        maxWidth="md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {label("ชื่อกิจกรรม", "Tiêu đề", "Title", "标题", "ຊື່ກິດຈະກຳ")} *
            </label>
            <Input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {label("ประเภท", "Loại", "Type", "类型", "ປະເພດ")}
              </label>
              <Select
                value={eventType}
                onChange={(e) => setEventType(e.target.value as DormEventType)}
              >
                {EVENT_TYPES.map((et) => (
                  <option key={et} value={et}>
                    {eventTypeLabel(et)}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t.common.date} *
              </label>
              <Input
                type="date"
                required
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {label("เวลาเริ่ม", "Bắt đầu", "Start Time", "开始时间", "ເວລາເລີ່ມ")}
              </label>
              <Input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {label("เวลาสิ้นสุด", "Kết thúc", "End Time", "结束时间", "ເວລາສິ້ນສຸດ")}
              </label>
              <Input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {label("สถานที่", "Địa điểm", "Location", "地点", "ສະຖານທີ່")}
            </label>
            <Input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {label("ผู้รับประกาศ", "Phạm vi", "Audience", "可见范围", "ຂອບເຂດ")}
              </label>
              <Select
                value={scope}
                onChange={(e) =>
                  setScope(e.target.value as "all" | "building" | "room")
                }
              >
                <option value="all">{t.common.all}</option>
                <option value="building">{t.common.building}</option>
                <option value="room">{t.common.room}</option>
              </Select>
            </div>
            {scope === "building" && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.common.building}
                </label>
                <Select
                  value={buildingId}
                  onChange={(e) => setBuildingId(e.target.value)}
                >
                  <option value="">--</option>
                  {buildings.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
              </div>
            )}
            {scope === "room" && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.common.room}
                </label>
                <Select
                  value={roomId}
                  onChange={(e) => setRoomId(e.target.value)}
                >
                  <option value="">--</option>
                  {rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.building?.code ?? ""} • {r.room_number}
                    </option>
                  ))}
                </Select>
              </div>
            )}
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {label("รายละเอียด", "Mô tả", "Description", "详情", "ລາຍລະອຽດ")}
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>
              {t.common.cancel}
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? t.common.saving : t.common.save}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        loading={isDeleting}
      />
    </AppShell>
  );
}
