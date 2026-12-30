"use client";

import { createClient } from "@/lib/supabase/client";
import type { Building, Room } from "@/types/database";

export interface RoomTransferRecord {
  id: string;
  member_id: string;
  from_room_id: string | null;
  to_room_id: string | null;
  reason: string;
  transferred_by: string | null;
  transferred_at: string;
  from_room?: (Room & { building?: Building | null }) | null;
  to_room?: (Room & { building?: Building | null }) | null;
}

export type DormEventType =
  | "inspection"
  | "cleaning"
  | "holiday"
  | "meeting"
  | "activity"
  | "other";

export interface DormEvent {
  id: string;
  title: string;
  description: string;
  event_type: DormEventType;
  event_date: string;
  start_time: string;
  end_time: string;
  location: string;
  target_scope: "all" | "building" | "room";
  target_building_id: string | null;
  target_room_id: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  building?: Pick<Building, "id" | "code" | "name"> | null;
  room?: Pick<Room, "id" | "room_number"> | null;
}

export interface AuditLogEntry {
  id: string;
  actor_id: string | null;
  actor_name: string;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  summary: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export type NotificationChannel = "telegram" | "line" | "email";

export interface NotificationSetting {
  id?: string;
  channel: NotificationChannel;
  enabled: boolean;
  webhook_url: string;
  target_chat_id: string;
  notify_announcements: boolean;
  notify_bills: boolean;
  notify_contract_expiry: boolean;
}

export function isMissingRelationError(err: unknown): boolean {
  const msg =
    err instanceof Error
      ? err.message
      : typeof err === "object" && err !== null && "message" in err
        ? String((err as { message: unknown }).message)
        : String(err);
  const code =
    typeof err === "object" && err !== null && "code" in err
      ? String((err as { code: unknown }).code)
      : "";
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    msg.includes("does not exist") ||
    msg.includes("schema cache")
  );
}

// === Room Transfer History ===
export async function listRoomTransfers(
  memberId: string
): Promise<RoomTransferRecord[]> {
  const supabase = createClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("room_transfer_history")
    .select(
      "*, from_room:rooms!room_transfer_history_from_room_id_fkey(id, room_number, building:buildings(id, code, name)), to_room:rooms!room_transfer_history_to_room_id_fkey(id, room_number, building:buildings(id, code, name))"
    )
    .eq("member_id", memberId)
    .order("transferred_at", { ascending: false })
    .limit(20);
  if (error) {
    if (isMissingRelationError(error)) return [];
    throw new Error(error.message);
  }
  return (data as RoomTransferRecord[]) ?? [];
}

export async function recordRoomTransfer(input: {
  member_id: string;
  from_room_id: string | null;
  to_room_id: string | null;
  reason?: string;
  transferred_by?: string | null;
}): Promise<void> {
  const supabase = createClient();
  if (!supabase) return;
  const { error } = await supabase.from("room_transfer_history").insert({
    member_id: input.member_id,
    from_room_id: input.from_room_id,
    to_room_id: input.to_room_id,
    reason: input.reason?.trim() ?? "",
    transferred_by: input.transferred_by ?? null,
  });
  if (error && !isMissingRelationError(error)) {
    throw new Error(error.message);
  }
}

// === Audit Logs (safe fire-and-forget logger) ===
export async function writeAuditLog(input: {
  actor_id?: string | null;
  actor_name?: string;
  actor_role?: string;
  action: string;
  entity_type: string;
  entity_id?: string | null;
  summary: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    const supabase = createClient();
    if (!supabase) return;
    await supabase.from("audit_logs").insert({
      actor_id: input.actor_id ?? null,
      actor_name: input.actor_name ?? "",
      actor_role: input.actor_role ?? "",
      action: input.action,
      entity_type: input.entity_type,
      entity_id: input.entity_id ?? null,
      summary: input.summary,
      metadata: input.metadata ?? {},
    });
  } catch {
    // Audit logging must never block primary user mutations
  }
}

export async function listAuditLogs(limit = 150): Promise<{
  rows: AuditLogEntry[];
  missingTable: boolean;
}> {
  const supabase = createClient();
  if (!supabase) return { rows: [], missingTable: false };
  const { data, error } = await supabase
    .from("audit_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) {
    if (isMissingRelationError(error)) return { rows: [], missingTable: true };
    throw new Error(error.message);
  }
  return { rows: (data as AuditLogEntry[]) ?? [], missingTable: false };
}

// === Dormitory Calendar Events ===
export async function listDormEvents(): Promise<{
  rows: DormEvent[];
  missingTable: boolean;
}> {
  const supabase = createClient();
  if (!supabase) return { rows: [], missingTable: false };
  const { data, error } = await supabase
    .from("dorm_events")
    .select(
      "*, building:buildings(id, code, name), room:rooms(id, room_number)"
    )
    .order("event_date", { ascending: true });
  if (error) {
    if (isMissingRelationError(error)) return { rows: [], missingTable: true };
    throw new Error(error.message);
  }
  return { rows: (data as DormEvent[]) ?? [], missingTable: false };
}

export interface DormEventInput {
  title: string;
  description: string;
  event_type: DormEventType;
  event_date: string;
  start_time: string;
  end_time: string;
  location: string;
  target_scope: "all" | "building" | "room";
  target_building_id: string | null;
  target_room_id: string | null;
  created_by?: string | null;
}

export async function createDormEvent(input: DormEventInput): Promise<void> {
  const supabase = createClient();
  if (!supabase) throw new Error("Supabase not configured");
  const { error } = await supabase.from("dorm_events").insert(input);
  if (error) throw new Error(error.message);
}

export async function updateDormEvent(
  id: string,
  input: Partial<DormEventInput>
): Promise<void> {
  const supabase = createClient();
  if (!supabase) throw new Error("Supabase not configured");
  const { error } = await supabase.from("dorm_events").update(input).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function deleteDormEvent(id: string): Promise<void> {
  const supabase = createClient();
  if (!supabase) throw new Error("Supabase not configured");
  const { error } = await supabase.from("dorm_events").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

// === External Notification Settings ===
export async function listNotificationSettings(): Promise<{
  rows: NotificationSetting[];
  missingTable: boolean;
}> {
  const supabase = createClient();
  if (!supabase) return { rows: [], missingTable: false };
  const { data, error } = await supabase
    .from("notification_settings")
    .select("*")
    .order("channel", { ascending: true });
  if (error) {
    if (isMissingRelationError(error)) return { rows: [], missingTable: true };
    throw new Error(error.message);
  }
  return { rows: (data as NotificationSetting[]) ?? [], missingTable: false };
}

export async function upsertNotificationSetting(
  setting: NotificationSetting,
  updatedBy?: string | null
): Promise<void> {
  const supabase = createClient();
  if (!supabase) throw new Error("Supabase not configured");
  const { error } = await supabase.from("notification_settings").upsert(
    {
      channel: setting.channel,
      enabled: setting.enabled,
      webhook_url: setting.webhook_url.trim(),
      target_chat_id: setting.target_chat_id.trim(),
      notify_announcements: setting.notify_announcements,
      notify_bills: setting.notify_bills,
      notify_contract_expiry: setting.notify_contract_expiry,
      updated_by: updatedBy ?? null,
    },
    { onConflict: "channel" }
  );
  if (error) throw new Error(error.message);
}
