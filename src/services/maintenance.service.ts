"use client";

import type { Building, Room } from "@/types/database";
import { assertNoError, requireSupabase, syncCaches } from "./supabaseHelper";

export type MaintenanceCategory =
  | "plumbing"
  | "electrical"
  | "ac_fan"
  | "furniture"
  | "other";

export type MaintenancePriority = "low" | "medium" | "high";

export type MaintenanceStatus =
  | "pending"
  | "in_progress"
  | "resolved"
  | "cancelled";

export interface MaintenanceRequest {
  id: string;
  room_id: string;
  reported_by: string | null;
  title: string;
  description: string;
  category: MaintenanceCategory;
  priority: MaintenancePriority;
  status: MaintenanceStatus;
  admin_notes: string | null;
  created_at: string;
  updated_at: string;
  room?: (Room & { building?: Building | null }) | null;
  reporter?: {
    id: string;
    full_name: string;
    email?: string | null;
  } | null;
}

export interface MaintenanceRequestInput {
  room_id: string;
  reported_by?: string | null;
  title: string;
  description: string;
  category: MaintenanceCategory;
  priority: MaintenancePriority;
  status?: MaintenanceStatus;
  admin_notes?: string | null;
}

export interface MaintenanceRequestUpdateInput {
  title?: string;
  description?: string;
  category?: MaintenanceCategory;
  priority?: MaintenancePriority;
  status?: MaintenanceStatus;
  admin_notes?: string | null;
}

export function isMissingMaintenanceTableError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  const lower = msg.toLowerCase();
  return (
    lower.includes("maintenance_requests") &&
    (lower.includes("does not exist") ||
      lower.includes("could not find") ||
      lower.includes("42p01") ||
      lower.includes("pgrst205") ||
      lower.includes("schema cache"))
  );
}

export async function listMaintenanceRequests(options?: {
  roomId?: string;
  status?: MaintenanceStatus | "all";
}): Promise<MaintenanceRequest[]> {
  const supabase = requireSupabase();
  let query = supabase
    .from("maintenance_requests")
    .select(
      "*, room:rooms(*, building:buildings(*)), reporter:profiles(id, full_name, email)"
    )
    .order("created_at", { ascending: false });

  if (options?.roomId) {
    query = query.eq("room_id", options.roomId);
  }
  if (options?.status && options.status !== "all") {
    query = query.eq("status", options.status);
  }

  const { data, error } = await query;
  assertNoError(error, "Failed to load maintenance requests");
  return (data as MaintenanceRequest[]) ?? [];
}

export async function createMaintenanceRequest(
  input: MaintenanceRequestInput
): Promise<MaintenanceRequest> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("maintenance_requests")
    .insert({
      room_id: input.room_id,
      reported_by: input.reported_by ?? null,
      title: input.title,
      description: input.description,
      category: input.category,
      priority: input.priority,
      status: input.status ?? "pending",
      admin_notes: input.admin_notes ?? null,
    })
    .select(
      "*, room:rooms(*, building:buildings(*)), reporter:profiles(id, full_name, email)"
    )
    .single();
  assertNoError(error, "Failed to submit maintenance request");
  syncCaches(["maintenance_page", "dashboard_page", "alerts"], "maintenance");
  return data as MaintenanceRequest;
}

export async function updateMaintenanceRequest(
  id: string,
  input: MaintenanceRequestUpdateInput
): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase
    .from("maintenance_requests")
    .update(input)
    .eq("id", id);
  assertNoError(error, "Failed to update maintenance request");
  syncCaches(["maintenance_page", "dashboard_page", "alerts"], "maintenance");
}

export async function deleteMaintenanceRequest(id: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase
    .from("maintenance_requests")
    .delete()
    .eq("id", id);
  assertNoError(error, "Failed to delete maintenance request");
  syncCaches(["maintenance_page", "dashboard_page", "alerts"], "maintenance");
}
