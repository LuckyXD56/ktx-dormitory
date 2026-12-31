"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Edit2, Megaphone, Pin, Plus, Send, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PushNotificationToggle } from "@/components/pwa/PushNotificationToggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { PageHeader } from "@/components/ui/PageHeader";
import { CardGridSkeleton } from "@/components/ui/TableSkeleton";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { useI18n, pickLang } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";
import { listAnnouncements, listBuildings, listRooms } from "@/services";
import {
  emitAlertsRefresh,
  getCached,
  invalidateCache,
  isCacheFresh,
  setCached,
  subscribeDormSync,
} from "@/lib/cache";
import { formatDateTime } from "@/lib/utils";
import type {
  Announcement,
  AnnouncementCategory,
  AnnouncementScope,
  Building,
  Room,
} from "@/types/database";

export default function AnnouncementsPage() {
  const { t, lang } = useI18n();
  const { user, isAdminOrAbove } = useAuth();
  const { showToast } = useToast();

  const initialAnn = getCached<{
    announcements: Announcement[];
    buildings: Building[];
    rooms: Room[];
  }>("announcements_page");

  const [announcements, setAnnouncements] = useState<Announcement[]>(
    initialAnn?.announcements ?? []
  );
  const [buildings, setBuildings] = useState<Building[]>(
    initialAnn?.buildings ?? []
  );
  const [rooms, setRooms] = useState<Room[]>(initialAnn?.rooms ?? []);
  const [loading, setLoading] = useState(!initialAnn);

  const [catFilter, setCatFilter] = useState("all");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Announcement | null>(null);
  const [aTitle, setATitle] = useState("");
  const [aContent, setAContent] = useState("");
  const [aCategory, setACategory] = useState<AnnouncementCategory>("general");
  const [aScope, setAScope] = useState<AnnouncementScope>("all");
  const [aBuildingId, setABuildingId] = useState("");
  const [aRoomId, setARoomId] = useState("");
  const [aPinned, setAPinned] = useState(false);
  const [saving, setSaving] = useState(false);

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [broadcastingId, setBroadcastingId] = useState<string | null>(null);
  const [sendPushOnCreate, setSendPushOnCreate] = useState(true);

  const broadcastAnnouncement = async (input: {
    announcementId?: string;
    title: string;
    content: string;
    targetScope: AnnouncementScope;
    targetBuildingId: string | null;
    targetRoomId: string | null;
  }) => {
    const scopeLabel =
      input.targetScope === "all"
        ? t.announcements.scopeAll
        : input.targetScope === "building"
          ? `${t.announcements.scopeBuilding}: ${buildings.find((b) => b.id === input.targetBuildingId)?.name ?? ""}`
          : `${t.announcements.scopeRoom}: ${rooms.find((r) => r.id === input.targetRoomId)?.room_number ?? ""}`;

    const res = await fetch("/api/notifications/broadcast", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        announcementId: input.announcementId,
        title: input.title,
        content: input.content,
        targetScope: input.targetScope,
        targetBuildingId: input.targetBuildingId,
        targetRoomId: input.targetRoomId,
        scopeLabel,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
      push?: { configured: boolean; sent: number; targeted: number };
      channels?: { channel: string; ok: boolean; skipped?: boolean }[];
    };
    if (!res.ok) {
      throw new Error(json.error || "Broadcast failed");
    }
    const okChannels = (json.channels ?? []).filter((c) => c.ok).length;
    const sentPush = json.push?.sent ?? 0;
    if (sentPush > 0 || okChannels > 0) {
      showToast(
        pickLang(lang, {
          th: `ส่งแจ้งเตือนแล้ว: Push ${sentPush} อุปกรณ์ · ช่องทางภายนอก ${okChannels} ช่องทาง`,
          vi: `Đã gửi thông báo: Push ${sentPush} thiết bị · Kênh ngoài ${okChannels}`,
          en: `Alert dispatched: ${sentPush} push device(s) · ${okChannels} external channel(s)`,
          zh: `已发送通知：Push ${sentPush} 台设备 · 外部渠道 ${okChannels} 个`,
          lo: `ສົ່ງແຈ້ງເຕືອນແລ້ວ: Push ${sentPush} ອຸປະກອນ · ຊ່ອງທາງພາຍນອກ ${okChannels} ຊ່ອງທາງ`,
        }),
        "success"
      );
    } else if (json.push && !json.push.configured && (json.channels ?? []).length === 0) {
      showToast(
        pickLang(lang, {
          th: "บันทึกประกาศแล้ว (แจ้งเตือนในกระดิ่งเว็บเรียบร้อย)",
          vi: "Đã đăng thông báo (đã hiện trên chuông thông báo trong ứng dụng)",
          en: "Announcement posted (in-app bell updated)",
          zh: "公告已发布（站内铃铛通知已更新）",
          lo: "ບັນທຶກປະກາດແລ້ວ (ແຈ້ງເຕືອນໃນກະດິ່ງເວັບຮຽບຮ້ອຍ)",
        }),
        "info"
      );
    }
  };

  const loadData = useCallback(async (force = false) => {
    const supabase = createClient();
    if (!supabase) return;
    if (!force && isCacheFresh("announcements_page", 15_000)) {
      setLoading(false);
      return;
    }
    if (!getCached("announcements_page")) setLoading(true);
    try {
      const [aData, bData, rData] = await Promise.all([
        listAnnouncements(),
        listBuildings(),
        listRooms(),
      ]);
      const payload = {
        announcements: aData,
        buildings: bData,
        rooms: rData,
      };
      setAnnouncements(payload.announcements);
      setBuildings(payload.buildings);
      setRooms(payload.rooms);
      setCached("announcements_page", payload);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.common.errorGeneric, "error");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  useEffect(() => {
    return subscribeDormSync(() => {
      loadData(true);
    });
  }, [loadData]);

  const refreshAnnouncements = async () => {
    invalidateCache("announcements_page");
    invalidateCache("dashboard_page");
    emitAlertsRefresh();
    await loadData(true);
  };

  const categoryLabel = (c: AnnouncementCategory) => {
    switch (c) {
      case "meeting":
        return t.announcements.catMeeting;
      case "cleaning":
        return t.announcements.catCleaning;
      case "inspection":
        return t.announcements.catInspection;
      case "rules":
        return t.announcements.catRules;
      case "activity":
        return t.announcements.catActivity;
      default:
        return t.announcements.catGeneral;
    }
  };

  const openAdd = () => {
    setEditing(null);
    setATitle("");
    setAContent("");
    setACategory("meeting");
    setAScope("all");
    setABuildingId(buildings[0]?.id ?? "");
    setARoomId(rooms[0]?.id ?? "");
    setAPinned(false);
    setSendPushOnCreate(true);
    setModalOpen(true);
  };

  const openEdit = (a: Announcement) => {
    setEditing(a);
    setATitle(a.title);
    setAContent(a.content);
    setACategory(a.category);
    setAScope(a.target_scope);
    setABuildingId(a.target_building_id ?? buildings[0]?.id ?? "");
    setARoomId(a.target_room_id ?? rooms[0]?.id ?? "");
    setAPinned(a.is_pinned);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = createClient();
    if (!supabase || !user) return;
    setSaving(true);
    try {
      const payload = {
        title: aTitle.trim(),
        content: aContent.trim(),
        category: aCategory,
        target_scope: aScope,
        target_building_id:
          aScope === "building" ? aBuildingId || null : null,
        target_room_id: aScope === "room" ? aRoomId || null : null,
        is_pinned: aPinned,
        created_by: user.id,
      };
      const { data: savedRow, error } = editing
        ? await supabase
            .from("announcements")
            .update(payload)
            .eq("id", editing.id)
            .select("id")
            .maybeSingle()
        : await supabase
            .from("announcements")
            .insert(payload)
            .select("id")
            .maybeSingle();

      if (error) {
        showToast(error.message, "error");
        return;
      }
      showToast(t.common.successSave, "success");
      setModalOpen(false);
      await refreshAnnouncements();

      if (!editing && sendPushOnCreate) {
        broadcastAnnouncement({
          announcementId: savedRow?.id,
          title: payload.title,
          content: payload.content,
          targetScope: payload.target_scope,
          targetBuildingId: payload.target_building_id,
          targetRoomId: payload.target_room_id,
        }).catch(() => {});
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingId) return;
    const supabase = createClient();
    if (!supabase) return;
    setDeleting(true);
    try {
      const { error } = await supabase
        .from("announcements")
        .delete()
        .eq("id", deletingId);
      if (error) {
        showToast(error.message, "error");
        return;
      }
      showToast(t.common.successDelete, "success");
      setDeletingId(null);
      await refreshAnnouncements();
    } finally {
      setDeleting(false);
    }
  };

  const visible = announcements.filter(
    (a) => catFilter === "all" || a.category === catFilter
  );

  return (
    <AppShell>
      <div className="space-y-6">
        <PageHeader
          title={t.announcements.title}
          subtitle={t.announcements.subtitle}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <PushNotificationToggle compact />
              {isAdminOrAbove && (
                <Button type="button" onClick={openAdd}>
                  <Plus className="h-4 w-4" />
                  {t.announcements.addAnnouncement}
                </Button>
              )}
            </div>
          }
        />

        {/* Category Filter */}
        <div className="flex flex-wrap gap-2">
          {(
            [
              "all",
              "meeting",
              "cleaning",
              "inspection",
              "rules",
              "activity",
              "general",
            ] as const
          ).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCatFilter(cat)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                catFilter === cat
                  ? "bg-navy-600 text-white shadow-xs"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              {cat === "all" ? t.common.all : categoryLabel(cat)}
            </button>
          ))}
        </div>

        {loading ? (
          <CardGridSkeleton count={3} columnsClass="grid-cols-1" />
        ) : visible.length === 0 ? (
          <div className="rounded-2xl border border-slate-200/90 bg-white shadow-2xs">
            <EmptyState
              icon={<Megaphone className="h-6 w-6" />}
              title={t.common.noData}
              action={
                isAdminOrAbove ? (
                  <Button type="button" size="sm" onClick={openAdd}>
                    <Plus className="h-4 w-4" />
                    {t.announcements.addAnnouncement}
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <div className="space-y-4">
            {visible.map((a) => (
              <div
                key={a.id}
                className={`rounded-2xl border p-5 shadow-xs ${
                  a.is_pinned
                    ? "border-navy-300 bg-navy-50/40"
                    : "border-slate-200 bg-white"
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {a.is_pinned && (
                        <Badge variant="navy">
                          <Pin className="h-3 w-3" />
                          {t.announcements.pinned}
                        </Badge>
                      )}
                      <Badge variant="sky">{categoryLabel(a.category)}</Badge>
                      <Badge variant="slate">
                        {a.target_scope === "all"
                          ? t.announcements.scopeAll
                          : a.target_scope === "building"
                          ? `${t.announcements.scopeBuilding}: ${a.building?.name ?? ""}`
                          : `${t.announcements.scopeRoom}: ${a.room?.room_number ?? ""}`}
                      </Badge>
                    </div>
                    <h2 className="text-lg font-bold text-slate-900">
                      {a.title}
                    </h2>
                    <p className="text-sm text-slate-700 whitespace-pre-line leading-relaxed">
                      {a.content}
                    </p>
                    <p className="text-xs text-slate-400 pt-1">
                      {t.announcements.publishedAt}:{" "}
                      {formatDateTime(a.published_at, lang)}
                      {a.author ? ` • ${a.author.full_name}` : ""}
                    </p>
                  </div>

                  {isAdminOrAbove && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={broadcastingId === a.id}
                        title={pickLang(lang, {
                          th: "ส่งแจ้งเตือนอีกครั้ง (Push + Telegram/LINE/Email)",
                          vi: "Gửi lại thông báo (Push + Telegram/LINE/Email)",
                          en: "Resend notification (Push + Telegram/LINE/Email)",
                          zh: "重新推送通知（Push + Telegram/LINE/Email）",
                          lo: "ສົ່ງແຈ້ງເຕືອນອີກຄັ້ງ (Push + Telegram/LINE/Email)",
                        })}
                        onClick={async () => {
                          setBroadcastingId(a.id);
                          try {
                            await broadcastAnnouncement({
                              announcementId: a.id,
                              title: a.title,
                              content: a.content,
                              targetScope: a.target_scope,
                              targetBuildingId: a.target_building_id,
                              targetRoomId: a.target_room_id,
                            });
                          } catch (err) {
                            showToast(
                              err instanceof Error ? err.message : t.common.errorGeneric,
                              "error"
                            );
                          } finally {
                            setBroadcastingId(null);
                          }
                        }}
                        className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-[#0d4b97] disabled:opacity-50"
                      >
                        <Send className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(a)}
                        className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-navy-700"
                      >
                        <Edit2 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingId(a.id)}
                        className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editing
            ? t.announcements.editAnnouncement
            : t.announcements.addAnnouncement
        }
        maxWidth="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {t.announcements.announcementTitle} *
            </label>
            <input
              type="text"
              required
              value={aTitle}
              onChange={(e) => setATitle(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t.announcements.category}
              </label>
              <select
                value={aCategory}
                onChange={(e) =>
                  setACategory(e.target.value as AnnouncementCategory)
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="meeting">{t.announcements.catMeeting}</option>
                <option value="cleaning">{t.announcements.catCleaning}</option>
                <option value="inspection">
                  {t.announcements.catInspection}
                </option>
                <option value="rules">{t.announcements.catRules}</option>
                <option value="activity">{t.announcements.catActivity}</option>
                <option value="general">{t.announcements.catGeneral}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t.announcements.targetScope}
              </label>
              <select
                value={aScope}
                onChange={(e) => setAScope(e.target.value as AnnouncementScope)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="all">{t.announcements.scopeAll}</option>
                <option value="building">{t.announcements.scopeBuilding}</option>
                <option value="room">{t.announcements.scopeRoom}</option>
              </select>
            </div>

            {aScope === "building" && (
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.common.building}
                </label>
                <select
                  value={aBuildingId}
                  onChange={(e) => setABuildingId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  {buildings.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {aScope === "room" && (
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.common.room}
                </label>
                <select
                  value={aRoomId}
                  onChange={(e) => setARoomId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  {rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.building?.name ?? r.building?.code} — {r.room_number}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {t.announcements.content} *
            </label>
            <textarea
              rows={4}
              required
              value={aContent}
              onChange={(e) => setAContent(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={aPinned}
                onChange={(e) => setAPinned(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-navy-600"
              />
              {t.announcements.pinTop}
            </label>
            {!editing && (
              <label className="inline-flex items-center gap-2 text-sm font-medium text-[#0d4b97] cursor-pointer">
                <input
                  type="checkbox"
                  checked={sendPushOnCreate}
                  onChange={(e) => setSendPushOnCreate(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-navy-600"
                />
                {pickLang(lang, {
                  th: "ส่งแจ้งเตือนทันที (Push + LINE / Telegram / Email)",
                  vi: "Gửi thông báo ngay (Push + LINE / Telegram / Email)",
                  en: "Send alert now (Push + LINE / Telegram / Email)",
                  zh: "立即推送通知（Push + LINE / Telegram / Email）",
                  lo: "ສົ່ງແຈ້ງເຕືອນທັນທີ (Push + LINE / Telegram / Email)",
                })}
              </label>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-navy-600 px-5 py-2 text-sm font-semibold text-white hover:bg-navy-700"
            >
              <Megaphone className="h-4 w-4" />
              {saving ? t.common.saving : t.common.save}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingId)}
        onClose={() => setDeletingId(null)}
        onConfirm={handleDelete}
        loading={deleting}
      />
    </AppShell>
  );
}
