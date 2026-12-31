"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  BedDouble,
  Calendar,
  Camera,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  Save,
  ShieldCheck,
  User,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/PageHeader";
import { PushNotificationToggle } from "@/components/pwa/PushNotificationToggle";
import { Select } from "@/components/ui/select";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { LANGUAGE_OPTIONS, pickLang, useI18n } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";
import { getInitials } from "@/lib/utils";
import {
  updateOwnPassword,
  updateOwnStudentProfile,
  updateSelfProfile,
  uploadOwnAvatar,
} from "@/services";
import type { Language, Member } from "@/types/database";

function parseDobFromNotes(notes: string | null | undefined): string {
  if (!notes) return "";
  const match = notes.match(/วันเกิด:\s*(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (!match) return "";
  const dd = match[1].padStart(2, "0");
  const mm = match[2].padStart(2, "0");
  const yyyy = match[3];
  return `${yyyy}-${mm}-${dd}`;
}

export default function ProfilePage() {
  const { t, lang, setLang } = useI18n();
  const { profile, role, isStudent, refreshProfile } = useAuth();
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Shared account fields
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [prefLang, setPrefLang] = useState<Language>("th");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  // Student personal member record
  const [member, setMember] = useState<Member | null>(null);
  const [loadingMember, setLoadingMember] = useState(false);
  const [linkCode, setLinkCode] = useState("");
  const [linking, setLinking] = useState(false);

  const [dob, setDob] = useState("");
  const [province, setProvince] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [guardianPhone, setGuardianPhone] = useState("");
  const [guardianRelation, setGuardianRelation] = useState("");
  const [emergencyNote, setEmergencyNote] = useState("");
  const [savingStudent, setSavingStudent] = useState(false);

  // Password change
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name || "");
      setPhone(profile.phone || "");
      setPrefLang(profile.preferred_language || "th");
      setAvatarUrl(profile.avatar_url || null);
    }
  }, [profile]);

  const loadStudentMember = useCallback(async () => {
    if (!isStudent || !profile?.member_id) {
      setMember(null);
      return;
    }
    const supabase = createClient();
    if (!supabase) return;
    setLoadingMember(true);
    try {
      const { data, error } = await supabase
        .from("members")
        .select("*, room:rooms(room_number, building:buildings(name))")
        .eq("id", profile.member_id)
        .maybeSingle();
      if (error) throw error;
      const m = data as Member | null;
      setMember(m);
      if (m) {
        setFullName(m.full_name || profile.full_name || "");
        setPhone(m.phone || profile.phone || "");
        setDob(m.date_of_birth || parseDobFromNotes(m.notes));
        setProvince(m.province || "");
        setGuardianName(m.guardian_name || "");
        setGuardianPhone(m.guardian_phone || "");
        setGuardianRelation(m.guardian_relation || "");
        setEmergencyNote(m.emergency_note || "");
        if (m.avatar_url) setAvatarUrl(m.avatar_url);
      }
    } catch {
      // ignore read failure; UI will still show account card
    } finally {
      setLoadingMember(false);
    }
  }, [isStudent, profile?.member_id, profile?.full_name, profile?.phone]);

  useEffect(() => {
    loadStudentMember();
  }, [loadStudentMember]);

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !profile) return;
    if (!file.type.startsWith("image/")) {
      showToast(
        pickLang(lang, {
          th: "กรุณาเลือกไฟล์รูปภาพ (JPG, PNG, WEBP)",
          vi: "Vui lòng chọn tệp hình ảnh (JPG, PNG, WEBP)",
          en: "Please select an image file (JPG, PNG, WEBP)",
          zh: "请选择图片文件（JPG、PNG、WEBP）",
          lo: "ກະລຸນາເລືອກໄຟລ໌ຮູບພາບ (JPG, PNG, WEBP)",
        }),
        "error"
      );
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      showToast(
        pickLang(lang, {
          th: "ขนาดรูปภาพต้องไม่เกิน 15 MB",
          vi: "Kích thước ảnh tối đa 15 MB",
          en: "Image size must be 15 MB or smaller",
          zh: "图片大小不能超过 15 MB",
          lo: "ຂະໜາດຮູບພາບຕ້ອງບໍ່ເກີນ 15 MB",
        }),
        "error"
      );
      return;
    }

    setUploadingAvatar(true);
    try {
      const { publicUrl } = await uploadOwnAvatar(profile.id, file, avatarUrl);
      setAvatarUrl(publicUrl);
      if (isStudent && profile.member_id) {
        await updateOwnStudentProfile({
          full_name: fullName || profile.full_name,
          phone,
          date_of_birth: dob || null,
          province,
          guardian_name: guardianName,
          guardian_phone: guardianPhone,
          guardian_relation: guardianRelation,
          emergency_note: emergencyNote,
          avatar_url: publicUrl,
        });
      } else {
        await updateSelfProfile(profile.id, {
          full_name: fullName || profile.full_name,
          phone,
          preferred_language: prefLang,
          avatar_url: publicUrl,
        });
      }
      await refreshProfile();
      await loadStudentMember();
      showToast(t.common.successSave, "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.common.errorGeneric, "error");
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSavingProfile(true);
    try {
      await updateSelfProfile(profile.id, {
        full_name: fullName,
        phone,
        preferred_language: prefLang,
        avatar_url: avatarUrl,
      });
      if (isStudent && profile.member_id) {
        await updateOwnStudentProfile({
          full_name: fullName,
          phone,
          date_of_birth: dob || null,
          province,
          guardian_name: guardianName,
          guardian_phone: guardianPhone,
          guardian_relation: guardianRelation,
          emergency_note: emergencyNote,
          avatar_url: avatarUrl,
        });
      }
      setLang(prefLang);
      await refreshProfile();
      await loadStudentMember();
      showToast(t.common.successSave, "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.common.errorGeneric, "error");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveStudentDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile?.member_id) return;
    setSavingStudent(true);
    try {
      await updateOwnStudentProfile({
        full_name: fullName,
        phone,
        date_of_birth: dob || null,
        province,
        guardian_name: guardianName,
        guardian_phone: guardianPhone,
        guardian_relation: guardianRelation,
        emergency_note: emergencyNote,
        avatar_url: avatarUrl,
      });
      await refreshProfile();
      await loadStudentMember();
      showToast(t.common.successSave, "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.common.errorGeneric, "error");
    } finally {
      setSavingStudent(false);
    }
  };

  const handleLinkStudentCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = createClient();
    if (!supabase || !linkCode.trim()) return;
    setLinking(true);
    try {
      const { data, error } = await supabase.rpc("claim_student_room_by_code", {
        p_student_code: linkCode.trim(),
      });
      if (error) {
        showToast(error.message, "error");
        return;
      }
      const res = data as {
        matched?: boolean;
        error?: string;
        room_number?: string;
        building_name?: string;
      } | null;
      if (!res?.matched) {
        showToast(
          pickLang(lang, {
            th: "ไม่พบรหัสนักศึกษา/พาสปอร์ตนี้ หรือไม่ตรงกับห้องพักของคุณ",
            vi: "Không tìm thấy mã SV/hộ chiếu hoặc không khớp với phòng của bạn.",
            en: "Student ID/Passport not found or does not match your room.",
            zh: "未找到该学号/护照号，或与您的房间不匹配。",
            lo: "ບໍ່ພົບລະຫັດນັກສຶກສາ/ພາດສະປອດນີ້ ຫຼື ບໍ່ກົງກັບຫ້ອງພັກຂອງທ່ານ",
          }),
          "error"
        );
        return;
      }
      showToast(t.common.successSave, "success");
      setLinkCode("");
      await refreshProfile();
      await loadStudentMember();
    } finally {
      setLinking(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      showToast(t.profile.newPassword, "error");
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast(t.profile.passwordMismatch, "error");
      return;
    }
    setSavingPassword(true);
    try {
      await updateOwnPassword(newPassword);
      setNewPassword("");
      setConfirmPassword("");
      showToast(t.profile.passwordUpdated, "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.common.errorGeneric, "error");
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <AppShell>
      <div className="space-y-6 max-w-5xl">
        <PageHeader
          title={t.profile.title}
          subtitle={t.profile.subtitle}
          icon={<User className="h-5 w-5" />}
          badge={
            profile && (
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={profile.is_active ? "emerald" : "rose"}>
                  {profile.is_active ? t.users.active : t.users.inactive}
                </Badge>
                <PushNotificationToggle compact />
              </div>
            )
          }
        />

        {/* Avatar Header Card */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="relative w-fit">
            {avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={avatarUrl}
                alt={fullName || "Avatar"}
                className="h-20 w-20 rounded-full object-cover ring-2 ring-navy-200 shadow-sm"
              />
            ) : (
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-navy-600 to-navy-800 text-xl font-bold text-white ring-2 ring-navy-100 shadow-sm">
                {getInitials(fullName || profile?.full_name || "U")}
              </div>
            )}
            <button
              type="button"
              disabled={uploadingAvatar || !profile}
              onClick={() => fileInputRef.current?.click()}
              aria-label="Upload avatar"
              className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-navy-700 text-white shadow hover:bg-navy-800 disabled:opacity-60 transition-colors"
            >
              {uploadingAvatar ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Camera className="h-3.5 w-3.5" />
              )}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleAvatarChange}
              className="hidden"
            />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <h2 className="text-lg font-bold text-slate-900 truncate">
              {fullName || profile?.full_name}
            </h2>
            <p className="text-xs text-slate-500 truncate">{profile?.email}</p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Badge variant="navy">{t.roles[role]}</Badge>
              {member?.room && (
                <Badge variant="sky" className="gap-1">
                  <BedDouble className="h-3 w-3" />
                  {member.room.building?.name ?? ""} · {member.room.room_number}
                </Badge>
              )}
              {member?.student_code && (
                <Badge variant="slate" className="font-mono">
                  {member.student_code}
                </Badge>
              )}
            </div>
            <p className="text-[11px] text-slate-400 pt-1">
              {pickLang(lang, {
                th: "กดไอคอนกล้องเพื่ออัปโหลดรูปโปรไฟล์ (รองรับสูงสุด 15 MB — ย่อเป็น WebP อัตโนมัติ)",
                vi: "Nhấn biểu tượng máy ảnh để tải ảnh đại diện (tối đa 15 MB — tự nén WebP)",
                en: "Click the camera icon to upload a photo (up to 15 MB — auto-compressed to WebP)",
                zh: "点击相机图标上传头像（最大 15 MB，自动压缩为 WebP）",
                lo: "ກົດໄອຄອນກ້ອງເພື່ອອັບໂຫຼດຮູບໂປຣໄຟລ໌ (ສູງສຸດ 15 MB — ຫຍໍ້ເປັນ WebP ອັດຕະໂນມັດ)",
              })}
            </p>
          </div>
        </div>

        {/* Account Info & Change Password */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleSaveProfile}
            className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs space-y-4"
          >
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <ShieldCheck className="h-4 w-4 text-navy-600" />
              <h2 className="text-sm font-bold text-slate-900">
                {t.profile.accountInfo}
              </h2>
            </div>

            <div className="space-y-1.5">
              <Label>{t.auth.email}</Label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <Input
                  value={profile?.email ?? ""}
                  disabled
                  className="pl-10 bg-slate-50"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="profile-fullname">{t.members.fullName} *</Label>
              <div className="relative">
                <User className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <Input
                  id="profile-fullname"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="profile-phone">{t.members.phone}</Label>
                <div className="relative">
                  <Phone className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <Input
                    id="profile-phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0xx-xxx-xxxx"
                    className="pl-10"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="profile-lang">{t.users.preferredLanguage}</Label>
                <Select
                  id="profile-lang"
                  value={prefLang}
                  onChange={(e) => setPrefLang(e.target.value as Language)}
                >
                  {LANGUAGE_OPTIONS.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.flag} {opt.nativeName} ({opt.shortLabel})
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <Button type="submit" disabled={savingProfile || !profile}>
                {savingProfile ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                {savingProfile ? t.common.saving : t.common.save}
              </Button>
            </div>
          </form>

          <form
            onSubmit={handleChangePassword}
            className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs space-y-4 h-fit"
          >
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <KeyRound className="h-4 w-4 text-navy-600" />
              <h2 className="text-sm font-bold text-slate-900">
                {t.profile.changePassword}
              </h2>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-password">{t.profile.newPassword}</Label>
              <Input
                id="new-password"
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="confirm-password">{t.profile.confirmPassword}</Label>
              <Input
                id="confirm-password"
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
              />
            </div>

            <div className="pt-2 flex justify-end">
              <Button type="submit" variant="outline" disabled={savingPassword || !profile}>
                {savingPassword ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <KeyRound className="h-4 w-4" />
                )}
                {savingPassword ? t.common.saving : t.profile.updatePasswordBtn}
              </Button>
            </div>
          </form>
        </div>

        {/* Student Personal Record Editor */}
        {isStudent && (
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-navy-600" />
                <h2 className="text-sm font-bold text-slate-900">
                  {pickLang(lang, {
                    th: "ข้อมูลส่วนตัวนักศึกษา (แก้ไขได้เฉพาะข้อมูลของคุณ)",
                    vi: "Thông tin cá nhân sinh viên (chỉ sửa thông tin của bạn)",
                    en: "Student Personal Details (edit your own info only)",
                    zh: "学生个人资料（仅可修改本人信息）",
                    lo: "ຂໍ້ມູນສ່ວນຕົວນັກສຶກສາ (ແກ້ໄຂໄດ້ສະເພາະຂໍ້ມູນຂອງທ່ານ)",
                  })}
                </h2>
              </div>
              <Badge variant="navy" className="gap-1">
                <Lock className="h-3 w-3" />
                {pickLang(lang, {
                  th: "แก้ห้อง/รหัสนักศึกษาไม่ได้",
                  vi: "Không thể tự đổi phòng/mã SV",
                  en: "Room & ID locked by Admin",
                  zh: "房间与学号由管理员锁定",
                  lo: "ແກ້ຫ້ອງ/ລະຫັດນັກສຶກສາບໍ່ໄດ້",
                })}
              </Badge>
            </div>

            {loadingMember ? (
              <div className="flex items-center gap-2 text-xs text-slate-500 py-4">
                <Loader2 className="h-4 w-4 animate-spin" />
                {t.common.loading}
              </div>
            ) : !member ? (
              <form
                onSubmit={handleLinkStudentCode}
                className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 space-y-3"
              >
                <p className="text-xs font-semibold text-amber-900">
                  {pickLang(lang, {
                    th: "ยืนยันรหัสนักศึกษา / เลขพาสปอร์ตของคุณเพื่อเปิดแก้ไขข้อมูลส่วนตัว",
                    vi: "Xác nhận mã SV / số hộ chiếu của bạn để mở chỉnh sửa thông tin cá nhân",
                    en: "Verify your Student ID / Passport number to unlock personal editing",
                    zh: "请输入您的学号/护照号以关联并编辑个人资料",
                    lo: "ຢືນຢັນລະຫັດນັກສຶກສາ / ເລກພາດສະປອດຂອງທ່ານເພື່ອເປີດແກ້ໄຂຂໍ້ມູນສ່ວນຕົວ",
                  })}
                </p>
                <div className="flex flex-col sm:flex-row gap-2 max-w-md">
                  <Input
                    required
                    value={linkCode}
                    onChange={(e) => setLinkCode(e.target.value)}
                    placeholder="3120224192 / PA0600320"
                    className="bg-white font-mono uppercase"
                  />
                  <Button type="submit" disabled={linking}>
                    {linking ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Link2 className="h-4 w-4" />
                    )}
                    {pickLang(lang, {
                      th: "เชื่อมข้อมูลของฉัน",
                      vi: "Liên kết hồ sơ",
                      en: "Link My Record",
                      zh: "绑定我的档案",
                      lo: "ເຊື່ອມຂໍ້ມູນຂອງຂ້ອຍ",
                    })}
                  </Button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleSaveStudentDetails} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <Label>{t.members.studentCode}</Label>
                    <Input
                      value={member.student_code}
                      disabled
                      className="bg-slate-50 font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="student-dob">
                      {pickLang(lang, {
                        th: "วันเดือนปีเกิด",
                        vi: "Ngày sinh",
                        en: "Date of Birth",
                        zh: "出生日期",
                        lo: "ວັນເດືອນປີເກີດ",
                      })}
                    </Label>
                    <div className="relative">
                      <Calendar className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                      <Input
                        id="student-dob"
                        type="date"
                        value={dob}
                        onChange={(e) => setDob(e.target.value)}
                        className="pl-10"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="student-province">
                      {pickLang(lang, {
                        th: "จังหวัด / แขวง",
                        vi: "Tỉnh / Thành phố",
                        en: "Province / Hometown",
                        zh: "省份 / 籍贯",
                        lo: "ແຂວງ / ພູມລຳເນົາ",
                      })}
                    </Label>
                    <div className="relative">
                      <MapPin className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                      <Input
                        id="student-province"
                        value={province}
                        onChange={(e) => setProvince(e.target.value)}
                        placeholder="Salavan / Sekong / Champasack"
                        className="pl-10"
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    {pickLang(lang, {
                      th: "ข้อมูลผู้ปกครอง & ติดต่อฉุกเฉิน",
                      vi: "Thông tin phụ huynh & liên hệ khẩn cấp",
                      en: "Guardian & Emergency Contact",
                      zh: "监护人与紧急联系人",
                      lo: "ຂໍ້ມູນຜູ້ປົກຄອງ & ຕິດຕໍ່ສຸກເສີນ",
                    })}
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="guardian-name">
                        {pickLang(lang, {
                          th: "ชื่อผู้ปกครอง",
                          vi: "Tên phụ huynh",
                          en: "Guardian Name",
                          zh: "监护人姓名",
                          lo: "ຊື່ຜູ້ປົກຄອງ",
                        })}
                      </Label>
                      <Input
                        id="guardian-name"
                        value={guardianName}
                        onChange={(e) => setGuardianName(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="guardian-phone">
                        {pickLang(lang, {
                          th: "เบอร์โทรผู้ปกครอง",
                          vi: "SĐT phụ huynh",
                          en: "Guardian Phone",
                          zh: "监护人电话",
                          lo: "ເບີໂທຜູ້ປົກຄອງ",
                        })}
                      </Label>
                      <Input
                        id="guardian-phone"
                        value={guardianPhone}
                        onChange={(e) => setGuardianPhone(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="guardian-relation">
                        {pickLang(lang, {
                          th: "ความสัมพันธ์",
                          vi: "Quan hệ",
                          en: "Relationship",
                          zh: "关系",
                          lo: "ຄວາມສຳພັນ",
                        })}
                      </Label>
                      <Input
                        id="guardian-relation"
                        value={guardianRelation}
                        onChange={(e) => setGuardianRelation(e.target.value)}
                        placeholder={pickLang(lang, {
                          th: "บิดา / มารดา / พี่",
                          vi: "Bố / Mẹ / Anh chị",
                          en: "Father / Mother / Sibling",
                          zh: "父亲 / 母亲 / 亲属",
                          lo: "ພໍ່ / ແມ່ / ອ້າຍເອື້ອຍ",
                        })}
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="emergency-note">
                      {pickLang(lang, {
                        th: "หมายเหตุฉุกเฉิน / ข้อมูลติดต่อเพิ่มเติม",
                        vi: "Ghi chú khẩn cấp / liên hệ bổ sung",
                        en: "Emergency Note / Additional Contact",
                        zh: "紧急备注 / 其他联系方式",
                        lo: "ໝາຍເຫດສຸກເສີນ / ຂໍ້ມູນຕິດຕໍ່ເພີ່ມເຕີມ",
                      })}
                    </Label>
                    <Input
                      id="emergency-note"
                      value={emergencyNote}
                      onChange={(e) => setEmergencyNote(e.target.value)}
                      placeholder={pickLang(lang, {
                        th: "เช่น Line / WhatsApp / Zalo / อาการแพ้ยา",
                        vi: "VD: Zalo / WhatsApp / dị ứng thuốc",
                        en: "e.g., Zalo / WhatsApp / allergies",
                        zh: "例如：Zalo / WhatsApp / 药物过敏",
                        lo: "ເຊັ່ນ Line / WhatsApp / Zalo / ອາການແພ້ຢາ",
                      })}
                    />
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <Button type="submit" disabled={savingStudent}>
                    {savingStudent ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    {savingStudent
                      ? t.common.saving
                      : pickLang(lang, {
                          th: "บันทึกข้อมูลส่วนตัว",
                          vi: "Lưu thông tin cá nhân",
                          en: "Save Personal Details",
                          zh: "保存个人资料",
                          lo: "ບັນທຶກຂໍ້ມູນສ່ວນຕົວ",
                        })}
                  </Button>
                </div>
              </form>
            )}
          </div>
        )}

        <p className="text-xs text-slate-400">
          {pickLang(lang, {
            th: "การเปลี่ยนแปลงทั้งหมดเชื่อมต่อและซิงค์โดยตรงกับ Supabase Auth, Profiles & Members",
            vi: "Mọi thay đổi được đồng bộ trực tiếp với Supabase Auth, Profiles & Members.",
            en: "All changes sync directly with Supabase Auth, Profiles & Members.",
            zh: "所有更改将直接同步至 Supabase Auth、个人资料与住宿档案。",
            lo: "ການປ່ຽນແປງທັງໝົດຈະຊິງຄ໌ໂດຍກົງກັບ Supabase Auth, Profiles & Members",
          })}
        </p>
      </div>
    </AppShell>
  );
}
