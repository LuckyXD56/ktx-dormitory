"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ArrowRight, Building2, History, Loader2, MoveRight } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/components/providers/AuthProvider";
import { pickLang, useI18n } from "@/lib/i18n";
import { updateMember } from "@/services";
import {
  listRoomTransfers,
  recordRoomTransfer,
  writeAuditLog,
  type RoomTransferRecord,
} from "@/services/priority3.service";
import { formatDateTime } from "@/lib/utils";
import type { Building, Member, Room } from "@/types/database";

interface Props {
  open: boolean;
  onClose: () => void;
  member: Member | null;
  rooms: (Room & { building?: Building | null })[];
  onTransferred: () => void;
}

export function RoomTransferModal({ open, onClose, member, rooms, onTransferred }: Props) {
  const { lang } = useI18n();
  const { user, profile, role } = useAuth();
  const [selectedRoomId, setSelectedRoomId] = useState<string>("");
  const [reason, setReason] = useState("");
  const [history, setHistory] = useState<RoomTransferRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const label = (th: string, vi: string, en: string, zh = en, lo = th) =>
    pickLang(lang, { th, vi, en, zh, lo });

  useEffect(() => {
    if (!open || !member) return;
    setSelectedRoomId("");
    setReason("");
    setError(null);
    setLoadingHistory(true);
    listRoomTransfers(member.id)
      .then((rows) => setHistory(rows))
      .catch(() => setHistory([]))
      .finally(() => setLoadingHistory(false));
  }, [open, member]);

  const groupedRooms = useMemo(() => {
    const available = rooms.filter(
      (r) => r.id !== member?.room_id && r.status !== "maintenance"
    );
    const map = new Map<string, { building: Building | null; rooms: (Room & { building?: Building | null })[] }>();
    for (const r of available) {
      const bid = r.building_id;
      if (!map.has(bid)) map.set(bid, { building: r.building ?? null, rooms: [] });
      map.get(bid)!.rooms.push(r);
    }
    return Array.from(map.values());
  }, [rooms, member?.room_id]);

  const currentRoom = member?.room
    ? `${member.room.building?.name ?? ""} · ${member.room.room_number}`
    : label("ยังไม่ได้กำหนดห้อง", "Chưa có phòng", "No room assigned", "未分配房间", "ຍັງບໍ່ໄດ້ກຳນົດຫ້ອງ");

  const targetRoom = rooms.find((r) => r.id === selectedRoomId);

  const handleTransfer = async () => {
    if (!member || !selectedRoomId) return;
    setSaving(true);
    setError(null);
    try {
      const fromRoomId = member.room_id;
      await updateMember(member.id, { room_id: selectedRoomId, status: "active" });
      await recordRoomTransfer({
        member_id: member.id,
        from_room_id: fromRoomId,
        to_room_id: selectedRoomId,
        reason,
        transferred_by: user?.id ?? null,
      }).catch(() => {});
      await writeAuditLog({
        actor_id: user?.id ?? null,
        actor_name: profile?.full_name ?? "",
        actor_role: role,
        action: "transfer_room",
        entity_type: "member",
        entity_id: member.id,
        summary: `Transferred ${member.full_name} to ${targetRoom?.building?.code ?? ""} ${targetRoom?.room_number ?? ""}`.trim(),
        metadata: { from_room_id: fromRoomId, to_room_id: selectedRoomId, reason },
      });
      onTransferred();
      onClose();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveFromRoom = async () => {
    if (!member) return;
    setSaving(true);
    setError(null);
    try {
      const fromRoomId = member.room_id;
      await updateMember(member.id, { room_id: null });
      await recordRoomTransfer({
        member_id: member.id,
        from_room_id: fromRoomId,
        to_room_id: null,
        reason: reason || "Removed from room",
        transferred_by: user?.id ?? null,
      }).catch(() => {});
      await writeAuditLog({
        actor_id: user?.id ?? null,
        actor_name: profile?.full_name ?? "",
        actor_role: role,
        action: "remove_from_room",
        entity_type: "member",
        entity_id: member.id,
        summary: `Removed ${member.full_name} from room`,
        metadata: { from_room_id: fromRoomId, reason },
      });
      onTransferred();
      onClose();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setSaving(false);
    }
  };

  if (!member) return null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={label("ย้ายห้องพัก & ประวัติ", "Chuyển phòng & lịch sử", "Room Transfer & History", "换房与记录", "ຍ້າຍຫ້ອງພັກ ແລະ ປະຫວັດ")}
      maxWidth="lg"
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3 rounded-xl bg-slate-50 border border-slate-200 p-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0d4b97]/10 text-[#0d4b97] font-bold text-sm">
            {member.full_name.charAt(0)}
          </div>
          <div>
            <p className="font-semibold text-slate-800 text-sm">{member.full_name}</p>
            <p className="text-xs text-slate-500">{member.student_code}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-sm">
          <div className="flex-1 rounded-lg bg-slate-100 px-3 py-2 text-slate-600 text-center text-xs font-medium">
            {currentRoom}
          </div>
          <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" />
          <div className={`flex-1 rounded-lg px-3 py-2 text-center text-xs font-medium transition-colors ${
            targetRoom
              ? "bg-[#0d4b97]/10 text-[#0d4b97] border border-[#0d4b97]/20"
              : "bg-slate-100 text-slate-400"
          }`}>
            {targetRoom
              ? `${targetRoom.building?.name ?? ""} · ${targetRoom.room_number}`
              : label("เลือกห้องปลายทาง...", "Chọn phòng đích...", "Select target room...", "选择目标房间...", "ເລືອກຫ້ອງປາຍທາງ...")}
          </div>
        </div>

        <div className="max-h-52 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
          {groupedRooms.length === 0 && (
            <p className="p-4 text-center text-sm text-slate-400">
              {label("ไม่มีห้องว่าง", "Không có phòng trống", "No rooms available", "暂无空房", "ບໍ່ມີຫ້ອງວ່າງ")}
            </p>
          )}
          {groupedRooms.map(({ building, rooms: bRooms }) => (
            <div key={building?.id ?? "none"}>
              <div className="sticky top-0 bg-slate-50 px-3 py-1.5 flex items-center gap-1.5 border-b border-slate-100">
                <Building2 className="h-3.5 w-3.5 text-slate-400" />
                <span className="text-xs font-bold text-slate-600 uppercase tracking-wide">
                  {building?.name ?? label("ไม่ระบุอาคาร", "Chưa xác định", "Unknown Building", "未知楼栋", "ບໍ່ລະບຸອາຄານ")}
                </span>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5 p-2">
                {bRooms.map((r) => {
                  const isFull = r.status === "full";
                  const isSelected = r.id === selectedRoomId;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => !isFull && setSelectedRoomId(r.id)}
                      disabled={isFull}
                      className={`rounded-lg border px-2 py-2 text-xs font-medium text-left transition-all ${
                        isSelected
                          ? "border-[#0d4b97] bg-[#0d4b97] text-white shadow-sm"
                          : isFull
                          ? "border-slate-100 bg-slate-50 text-slate-300 cursor-not-allowed"
                          : "border-slate-200 hover:border-[#0d4b97]/40 hover:bg-blue-50 text-slate-700"
                      }`}
                    >
                      <span className="block font-bold">{r.room_number}</span>
                      <span className={`block text-[10px] mt-0.5 ${isSelected ? "text-blue-200" : "text-slate-400"}`}>
                        {isFull ? label("เต็ม", "Đầy", "Full", "已满", "ເຕັມ") : label("ว่าง", "Trống", "Available", "可用", "ວ່າງ")}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            {label("เหตุผลการย้ายห้อง (ไม่บังคับ)", "Lý do chuyển phòng (tùy chọn)", "Transfer reason (optional)", "换房原因（可选）", "ເຫດຜົນການຍ້າຍຫ້ອງ (ບໍ່ບັງຄັບ)")}
          </label>
          <Input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={label("เช่น ขออยู่กับเพื่อนร่วมคณะ", "VD: Chuyển ở cùng bạn", "e.g., Request to stay with classmates", "例如：申请与同学同住", "ເຊັ່ນ: ຂໍຢູ່ກັບໝູ່")}
          />
        </div>

        {/* Transfer History */}
        <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
            <History className="h-3.5 w-3.5 text-navy-600" />
            <span>
              {label("ประวัติการย้ายห้อง", "Lịch sử chuyển phòng", "Transfer History", "换房历史", "ປະຫວັດການຍ້າຍຫ້ອງ")}
            </span>
          </div>
          {loadingHistory ? (
            <p className="text-xs text-slate-400">{label("กำลังโหลด...", "Đang tải...", "Loading...", "加载中...", "ກຳລັງໂຫຼດ...")}</p>
          ) : history.length === 0 ? (
            <p className="text-xs text-slate-400">
              {label("ยังไม่มีประวัติการย้ายห้อง", "Chưa có lịch sử chuyển phòng", "No transfer history yet", "暂无换房记录", "ຍັງບໍ່ມີປະຫວັດການຍ້າຍຫ້ອງ")}
            </p>
          ) : (
            <div className="max-h-28 overflow-y-auto space-y-1.5">
              {history.map((h) => (
                <div key={h.id} className="flex items-center justify-between gap-2 rounded-lg bg-white border border-slate-200/70 px-2.5 py-1.5 text-[11px]">
                  <div className="min-w-0">
                    <span className="font-semibold text-slate-700">
                      {h.from_room
                        ? `${h.from_room.building?.code ?? ""} ${h.from_room.room_number}`
                        : "—"}
                    </span>
                    <span className="mx-1.5 text-slate-400">→</span>
                    <span className="font-semibold text-navy-700">
                      {h.to_room
                        ? `${h.to_room.building?.code ?? ""} ${h.to_room.room_number}`
                        : label("นำออก", "Rời phòng", "Removed", "移出", "ນຳອອກ")}
                    </span>
                    {h.reason && (
                      <span className="ml-2 text-slate-500">({h.reason})</span>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-400 shrink-0">
                    {formatDateTime(h.transferred_at, lang)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {error && (
          <p className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        <div className="flex justify-between gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleRemoveFromRoom}
            disabled={saving || !member.room_id}
            className="text-rose-600 hover:bg-rose-50 text-xs"
          >
            {label("นำออกจากห้อง", "Rời khỏi phòng", "Remove from room", "移出房间", "ນຳອອກຈາກຫ້ອງ")}
          </Button>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose} disabled={saving}>
              {label("ยกเลิก", "Hủy", "Cancel", "取消", "ຍົກເລີກ")}
            </Button>
            <Button
              onClick={handleTransfer}
              disabled={!selectedRoomId || saving}
              className="gap-1.5"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <MoveRight className="h-4 w-4" />
              )}
              {label("ยืนยันย้ายห้อง", "Xác nhận chuyển", "Confirm Transfer", "确认换房", "ຢືນຢັນຍ້າຍຫ້ອງ")}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
