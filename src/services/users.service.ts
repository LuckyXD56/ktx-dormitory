"use client";

import type { Language, Profile, UserRole } from "@/types/database";
import { compressImageForUpload, extractDormFilePath } from "@/lib/image";
import { assertNoError, requireSupabase, syncCaches } from "./supabaseHelper";

export async function listProfiles(): Promise<Profile[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .order("created_at", { ascending: true });
  assertNoError(error, "Failed to load user profiles");
  return (data as Profile[]) ?? [];
}

export async function updateProfileRole(
  userId: string,
  role: UserRole
): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase
    .from("profiles")
    .update({ role })
    .eq("id", userId);
  assertNoError(error, "Failed to update role");
  syncCaches([], "profiles");
}

export async function updateProfileActive(
  userId: string,
  isActive: boolean
): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase
    .from("profiles")
    .update({ is_active: isActive })
    .eq("id", userId);
  assertNoError(error, "Failed to update account status");
  syncCaches([], "profiles");
}

export async function updateSelfProfile(
  userId: string,
  input: {
    full_name: string;
    phone: string;
    preferred_language: Language;
    avatar_url?: string | null;
  }
): Promise<void> {
  const supabase = requireSupabase();
  const payload: Record<string, unknown> = {
    full_name: input.full_name.trim(),
    phone: input.phone.trim(),
    preferred_language: input.preferred_language,
  };
  if (input.avatar_url !== undefined) {
    payload.avatar_url = input.avatar_url;
  }
  const { error } = await supabase
    .from("profiles")
    .update(payload)
    .eq("id", userId);
  assertNoError(error, "Failed to update profile");
  syncCaches([], "profiles");
}

export async function uploadOwnAvatar(
  userId: string,
  file: File,
  previousAvatarUrl?: string | null
): Promise<{ publicUrl: string; originalBytes: number; compressedBytes: number }> {
  const supabase = requireSupabase();
  const compressed = await compressImageForUpload(file, {
    maxSize: 512,
    squareCrop: true,
    quality: 0.82,
    maxInputBytes: 15 * 1024 * 1024,
  });
  const ext =
    (compressed.file.name.split(".").pop() || "webp")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "") || "webp";
  const path = `avatars/${userId}/avatar-${Date.now()}.${ext}`;
  const { error: uploadError } = await supabase.storage
    .from("dorm-files")
    .upload(path, compressed.file, {
      upsert: true,
      cacheControl: "31536000",
      contentType: compressed.file.type,
    });
  assertNoError(uploadError, "Failed to upload avatar");

  const oldPath = extractDormFilePath(previousAvatarUrl);
  if (oldPath && oldPath !== path && oldPath.startsWith(`avatars/${userId}/`)) {
    supabase.storage.from("dorm-files").remove([oldPath]).catch(() => {});
  }

  const { data } = supabase.storage.from("dorm-files").getPublicUrl(path);
  return {
    publicUrl: data.publicUrl,
    originalBytes: compressed.originalBytes,
    compressedBytes: compressed.compressedBytes,
  };
}

export async function updateOwnStudentProfile(input: {
  full_name: string;
  phone: string;
  date_of_birth: string | null;
  province: string;
  guardian_name: string;
  guardian_phone: string;
  guardian_relation: string;
  emergency_note: string;
  avatar_url?: string | null;
}): Promise<void> {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc("update_own_student_profile", {
    p_full_name: input.full_name.trim(),
    p_phone: input.phone.trim(),
    p_date_of_birth: input.date_of_birth || null,
    p_province: input.province.trim(),
    p_guardian_name: input.guardian_name.trim(),
    p_guardian_phone: input.guardian_phone.trim(),
    p_guardian_relation: input.guardian_relation.trim(),
    p_emergency_note: input.emergency_note.trim(),
    p_avatar_url: input.avatar_url ?? null,
  });
  assertNoError(error, "Failed to update student profile");
  const res = data as { ok?: boolean; error?: string } | null;
  if (!res?.ok) {
    throw new Error(res?.error || "Failed to update student profile");
  }
  syncCaches([], "profiles");
}

export async function updateOwnPassword(newPassword: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  assertNoError(error, "Failed to update password");
}

export async function createStaffAccount(payload: {
  email: string;
  password: string;
  full_name: string;
  role: UserRole;
  phone: string;
  preferred_language: Language;
}): Promise<void> {
  const res = await fetch("/api/users", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.error || "Failed to create account");
  }
  syncCaches([], "profiles");
}

export async function deleteStaffAccount(userId: string): Promise<void> {
  const res = await fetch("/api/users", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ userId }),
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.error || "Failed to delete account");
  }
  syncCaches([], "profiles");
}
