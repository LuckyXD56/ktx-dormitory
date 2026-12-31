"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Building2,
  ClipboardCheck,
  CreditCard,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Loader2,
  Lock,
  Mail,
  ShieldAlert,
  ShieldCheck,
  User,
  UserPlus,
} from "lucide-react";
import { ConstellationCanvas } from "@/components/auth/ConstellationCanvas";
import { InstallAppButton } from "@/components/pwa/InstallAppButton";
import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";
import { createClient } from "@/lib/supabase/client";
import { pickLang, useI18n } from "@/lib/i18n";
import { useToast } from "@/components/providers/ToastProvider";

export default function LoginPage() {
  const { t, lang } = useI18n();
  const { showToast } = useToast();
  const heroRef = useRef<HTMLElement | null>(null);
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [fullName, setFullName] = useState("");
  const [studentCode, setStudentCode] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [inactiveNotice, setInactiveNotice] = useState(false);
  const [signupNotice, setSignupNotice] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("inactive") === "1") {
        setInactiveNotice(true);
      }
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = createClient();
    if (!supabase) {
      window.location.href = "/setup";
      return;
    }

    setSubmitting(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        const raw = (error.message || "").trim();
        const isOpaque = !raw || raw === "{}";
        showToast(
          isOpaque
            ? pickLang(lang, {
                th: "เกิดข้อผิดพลาดในการเข้าสู่ระบบ กรุณาลองใหม่อีกครั้ง",
                vi: "Đã xảy ra lỗi khi đăng nhập. Vui lòng thử lại.",
                en: "Sign-in failed. Please try again.",
                zh: "登录失败，请重试。",
                lo: "ເກີດຂໍ້ຜິດພາດໃນການເຂົ້າສູ່ລະບົບ ກະລຸນາລອງໃໝ່ອີກຄັ້ງ",
              })
            : raw,
          "error"
        );
        return;
      }
      if (data.user) {
        const { data: prof } = await supabase
          .from("profiles")
          .select("is_active")
          .eq("id", data.user.id)
          .single();
        if (prof && prof.is_active === false) {
          await supabase.auth.signOut();
          showToast(t.auth.inactiveAccount, "error");
          return;
        }
        window.location.href = "/";
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = createClient();
    if (!supabase) {
      window.location.href = "/setup";
      return;
    }

    if (password.length < 6) {
      showToast(
        pickLang(lang, {
          th: "รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร",
          vi: "Mật khẩu phải có ít nhất 6 ký tự",
          en: "Password must be at least 6 characters",
          zh: "密码至少需要 6 个字符",
          lo: "ລະຫັດຜ່ານຕ້ອງມີຢ່າງໜ້ອຍ 6 ຕົວອັກສອນ",
        }),
        "error"
      );
      return;
    }

    if (password !== confirmPassword) {
      showToast(
        pickLang(lang, {
          th: "รหัสผ่านทั้งสองช่องไม่ตรงกัน",
          vi: "Hai mật khẩu không khớp",
          en: "Passwords do not match",
          zh: "两次输入的密码不一致",
          lo: "ລະຫັດຜ່ານທັງສອງຊ່ອງບໍ່ກົງກັນ",
        }),
        "error"
      );
      return;
    }

    setSubmitting(true);
    setSignupNotice(null);
    try {
      const trimmedCode = studentCode.trim().toUpperCase();
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: fullName.trim(),
            role: "student",
            preferred_language: lang,
          },
        },
      });
      if (error) {
        const raw = (error.message || "").trim();
        const isOpaque = !raw || raw === "{}";
        showToast(
          isOpaque
            ? pickLang(lang, {
                th: "ระบบส่งอีเมลยืนยันขัดข้อง (กรุณาแจ้ง Admin ตรวจสอบการตั้งค่า SMTP)",
                vi: "Không thể gửi email xác nhận (vui lòng báo Admin kiểm tra cấu hình SMTP).",
                en: "Unable to send confirmation email (please ask Admin to check SMTP settings).",
                zh: "无法发送验证邮件（请联系管理员检查 SMTP 设置）。",
                lo: "ລະບົບສົ່ງອີເມວຢືນຢັນຂັດຂ້ອງ (ກະລຸນາແຈ້ງ Admin ກວດສອບການຕັ້ງຄ່າ SMTP)",
              })
            : raw,
          "error"
        );
        return;
      }

      if (data.session) {
        if (trimmedCode) {
          const { data: claimData } = await supabase.rpc(
            "claim_student_room_by_code",
            { p_student_code: trimmedCode }
          );
          const claimed = claimData as { matched?: boolean; room_number?: string; building_name?: string } | null;
          if (claimed?.matched) {
            showToast(
              pickLang(lang, {
                th: `สมัครสำเร็จและเชื่อมต่อห้อง ${claimed.building_name ?? ""} ${claimed.room_number ?? ""} แล้ว!`,
                vi: `Đăng ký thành công và đã liên kết phòng ${claimed.building_name ?? ""} ${claimed.room_number ?? ""}!`,
                en: `Account created and linked to ${claimed.building_name ?? ""} ${claimed.room_number ?? ""}!`,
                zh: `注册成功并已绑定房间 ${claimed.building_name ?? ""} ${claimed.room_number ?? ""}！`,
                lo: `ສະໝັກສຳເລັດ ແລະ ເຊື່ອມຕໍ່ຫ້ອງ ${claimed.building_name ?? ""} ${claimed.room_number ?? ""} ແລ້ວ!`,
              }),
              "success"
            );
          } else {
            showToast(
              pickLang(lang, {
                th: "สร้างบัญชีสำเร็จ! คุณสามารถเชื่อมต่อห้องพักได้จากหน้าหลัก",
                vi: "Tạo tài khoản thành công! Bạn có thể liên kết phòng tại trang chủ.",
                en: "Account created! You can link your room from the dashboard.",
                zh: "账号创建成功！您可以在首页绑定您的房间。",
                lo: "ສ້າງບັນຊີສຳເລັດ! ທ່ານສາມາດເຊື່ອມຕໍ່ຫ້ອງພັກໄດ້ຈາກໜ້າຫຼັກ",
              }),
              "info"
            );
          }
        }
        window.location.href = "/";
        return;
      }

      setSignupNotice(
        pickLang(lang, {
          th: "สร้างบัญชีสำเร็จแล้ว! กรุณาตรวจสอบอีเมลเพื่อยืนยันบัญชี จากนั้นเข้าสู่ระบบและกรอกรหัสนักศึกษา/พาสปอร์ตเพื่อเชื่อมต่อห้องพัก",
          vi: "Tạo tài khoản thành công! Vui lòng kiểm tra email để xác nhận, sau đó đăng nhập và nhập mã SV/hộ chiếu để liên kết phòng.",
          en: "Account created! Please check your email to confirm your account, then sign in and enter your Student ID/Passport to link your room.",
          zh: "账号创建成功！请前往邮箱验证后登录，并输入学号/护照号绑定房间。",
          lo: "ສ້າງບັນຊີສຳເລັດແລ້ວ! ກະລຸນາກວດສອບອີເມວເພື່ອຢືນຢັນບັນຊີ ຈາກນັ້ນເຂົ້າສູ່ລະບົບ ແລະ ປ້ອນລະຫັດນັກສຶກສາ/ພາດສະປອດເພື່ອເຊື່ອມຕໍ່ຫ້ອງພັກ",
        })
      );
      setMode("signin");
      setPassword("");
      setConfirmPassword("");
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotInfo = () => {
    showToast(
      pickLang(lang, {
        th: "กรุณาติดต่อผู้ดูแลระบบหอพัก (Admin) เพื่อขอรีเซ็ตรหัสผ่านใหม่",
        vi: "Vui lòng liên hệ Quản trị viên KTX (Admin) để được cấp lại mật khẩu.",
        en: "Please contact the Dormitory Admin to reset your password.",
        zh: "请联系宿舍管理员 (Admin) 重置您的密码。",
        lo: "ກະລຸນາຕິດຕໍ່ຜູ້ດູແລລະບົບຫໍພັກ (Admin) ເພື່ອຂໍຕັ້ງລະຫັດຜ່ານໃໝ່",
      }),
      "info"
    );
  };

  const features = [
    {
      icon: Building2,
      accent: "bg-amber-400 text-[#0a2f66]",
      mobileAccent: "bg-amber-50 text-amber-600 border border-amber-200/80",
      title: pickLang(lang, {
        th: "จัดการห้องพักและนักศึกษา",
        vi: "Quản lý phòng ở & sinh viên",
        en: "Rooms & Resident Management",
        zh: "房间与住宿生管理",
        lo: "ຈັດການຫ້ອງພັກ ແລະ ນັກສຶກສາ",
      }),
      desc: pickLang(lang, {
        th: "ติดตามเตียงว่าง อาคาร และข้อมูลผู้พักอาศัยแบบเรียลไทม์",
        vi: "Theo dõi giường trống, tòa nhà và hồ sơ nội trú theo thời gian thực",
        en: "Track bed availability, buildings, and resident records in real time",
        zh: "实时掌握空余床位、楼栋分布及住宿生档案",
        lo: "ຕິດຕາມຕຽງວ່າງ ອາຄານ ແລະ ຂໍ້ມູນຜູ້ພັກອາໄສແບບສົດ",
      }),
    },
    {
      icon: ClipboardCheck,
      accent: "bg-white text-[#0d4a96]",
      mobileAccent: "bg-blue-50 text-[#0d4a96] border border-blue-200/80",
      title: pickLang(lang, {
        th: "เช็กชื่อเข้า-ออก & ค่าธรรมเนียม",
        vi: "Điểm danh & quản lý lệ phí",
        en: "Attendance & Fee Billing",
        zh: "出入考勤与收费管理",
        lo: "ເຊັກຊື່ເຂົ້າ-ອອກ ແລະ ຄ່າທຳນຽມ",
      }),
      desc: pickLang(lang, {
        th: "บันทึกเวลาเข้าหอ ออกบิลรายเดือน และพิมพ์ใบเสร็จสกุลเงิน VND",
        vi: "Kiểm soát ra/vào ký túc xá, xuất hóa đơn tháng và in biên lai VND",
        en: "Log check-ins, generate monthly bills, and print VND receipts",
        zh: "记录归寝考勤，批量生成月度账单并打印越南盾收据",
        lo: "ບັນທຶກເວລາເຂົ້າຫໍ ອອກບິນປະຈຳເດືອນ ແລະ ພິມໃບຮັບເງິນ VND",
      }),
    },
  ];

  const moduleChips = [
    {
      icon: Building2,
      label: pickLang(lang, {
        th: "อาคารและห้องพัก",
        vi: "Phòng & Tòa nhà",
        en: "Buildings & Rooms",
        zh: "楼栋与房间",
        lo: "ອາຄານ ແລະ ຫ້ອງພັກ",
      }),
    },
    {
      icon: ClipboardCheck,
      label: pickLang(lang, {
        th: "เช็กชื่อเข้า-ออก",
        vi: "Điểm danh",
        en: "Attendance",
        zh: "出入考勤",
        lo: "ເຊັກຊື່ເຂົ້າ-ອອກ",
      }),
    },
    {
      icon: CreditCard,
      label: pickLang(lang, {
        th: "ค่าธรรมเนียม VND",
        vi: "Thu phí VND",
        en: "VND Billing",
        zh: "越南盾收费",
        lo: "ຄ່າທຳນຽມ VND",
      }),
    },
    {
      icon: FileSpreadsheet,
      label: pickLang(lang, {
        th: "รายงาน Excel/PDF",
        vi: "Báo cáo",
        en: "Excel / PDF Reports",
        zh: "Excel / PDF 报表",
        lo: "ລາຍງານ Excel/PDF",
      }),
    },
  ];

  return (
    <div className="min-h-screen flex flex-col lg:grid lg:grid-cols-2 bg-[#f5f8fc]">
      {/* Left Brand Showcase (Desktop) & Top Hero Strip (Mobile) */}
      <section
        ref={heroRef}
        className="relative overflow-hidden bg-gradient-to-br from-[#0b3c7d] via-[#0d4b97] to-[#072652] text-white lg:border-r-[3px] lg:border-amber-400/90 px-6 pt-8 pb-12 sm:px-10 lg:px-14 lg:py-12 flex flex-col justify-center"
      >
        {/* Interactive Drifting Constellation & Stars */}
        <ConstellationCanvas containerRef={heroRef} />

        {/* Subtle Ambient Radial Nebula Glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full bg-amber-400/15 blur-3xl animate-pulse"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -right-16 h-96 w-96 rounded-full bg-sky-400/15 blur-3xl animate-pulse"
        />

        <div className="relative z-10 max-w-lg mx-auto lg:mx-0 w-full space-y-6">
          {/* Eyebrow */}
          <div className="flex items-center gap-2.5 text-[11px] sm:text-xs font-bold uppercase tracking-[0.16em] text-amber-300">
            <span className="h-[2px] w-6 rounded-full bg-amber-400" />
            <span>
              {pickLang(lang, {
                th: "KTX CONTROL • ระบบจัดการหอพัก",
                vi: "ĐÔ THỊ QUẢN SINH VIÊN • KÝ TÚC XÁ",
                en: "DORMITORY CONTROL CENTER",
                zh: "学生宿舍智慧管理中心",
                lo: "KTX CONTROL • ລະບົບຈັດການຫໍພັກ",
              })}
            </span>
          </div>

          {/* Main Headline */}
          <div className="space-y-2">
            <h1 className="text-2xl sm:text-4xl lg:text-[40px] font-bold leading-[1.18] tracking-tight text-white">
              {pickLang(lang, {
                th: (
                  <>
                    ระบบบริหารจัดการ{" "}
                    <span className="text-amber-400">หอพักนักศึกษา</span>
                  </>
                ),
                vi: (
                  <>
                    Hệ thống quản lý{" "}
                    <span className="text-amber-400">Ký túc xá sinh viên</span>
                  </>
                ),
                en: (
                  <>
                    Student{" "}
                    <span className="text-amber-400">Dormitory Management</span>
                  </>
                ),
                zh: (
                  <>
                    学生{" "}
                    <span className="text-amber-400">宿舍综合管理系统</span>
                  </>
                ),
                lo: (
                  <>
                    ລະບົບບໍລິຫານຈັດການ{" "}
                    <span className="text-amber-400">ຫໍພັກນັກສຶກສາ</span>
                  </>
                ),
              })}
            </h1>
            <p className="text-sm sm:text-base text-blue-100/85 font-medium">
              {pickLang(lang, {
                th: "Trường Đại học Sư phạm - Đại học Đà Nẵng (UED)",
                vi: "Trường Đại học Sư phạm - Đại học Đà Nẵng",
                en: "University of Science and Education - The University of Danang",
                zh: "岘港大学附属师范大学 · 国际学生宿舍",
                lo: "ມະຫາວິທະຍາໄລສ້າງຄູ - ມະຫາວິທະຍາໄລດານັງ (UED)",
              })}
            </p>
          </div>

          {/* Desktop Feature Cards */}
          <div className="hidden lg:flex flex-col gap-3 pt-1">
            {features.map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.title}
                  className="flex items-center gap-3.5 rounded-2xl border border-white/15 bg-white/10 backdrop-blur-md px-4 py-3.5 transition-colors hover:bg-white/15"
                >
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-sm ${feat.accent}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-bold text-white leading-snug">
                      {feat.title}
                    </h2>
                    <p className="text-xs text-blue-100/80 mt-0.5">
                      {feat.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Module Chips */}
          <div className="hidden lg:block space-y-2 pt-1">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-blue-200/70">
              {pickLang(lang, {
                th: "โมดูลหลักในระบบ",
                vi: "CHỨC NĂNG CHÍNH TRONG HỆ THỐNG",
                en: "CORE SYSTEM MODULES",
                zh: "核心系统功能模块",
                lo: "ໂມດູນຫຼັກໃນລະບົບ",
              })}
            </p>
            <div className="flex flex-wrap gap-2">
              {moduleChips.map((chip) => {
                const ChipIcon = chip.icon;
                return (
                  <span
                    key={chip.label}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-blue-50"
                  >
                    <ChipIcon className="h-3.5 w-3.5 text-amber-300" />
                    {chip.label}
                  </span>
                );
              })}
            </div>
          </div>

          {/* Desktop Security Notice */}
          <div className="hidden lg:block border-l-2 border-amber-400 pl-3.5 py-0.5 text-xs text-blue-100/80 leading-relaxed">
            {pickLang(lang, {
              th: "นักศึกษาสามารถสมัครบัญชีได้ด้วยตนเองและเชื่อมต่อห้องพักด้วยรหัสนักศึกษา/พาสปอร์ต ทุกข้อมูลป้องกันสิทธิ์ระดับฐานข้อมูล",
              vi: "Sinh viên có thể tự tạo tài khoản và liên kết phòng bằng mã SV/hộ chiếu. Mọi dữ liệu đều được bảo mật theo phân quyền.",
              en: "Students can self-register and link their room with their Student ID/Passport. All records are protected by row-level security.",
              zh: "学生可自主注册账号并使用学号/护照号绑定房间，所有数据均受数据库级权限保护。",
              lo: "ນັກສຶກສາສາມາດສະໝັກບັນຊີດ້ວຍຕົນເອງ ແລະ ເຊື່ອມຕໍ່ຫ້ອງພັກດ້ວຍລະຫັດນັກສຶກສາ/ພາດສະປອດ ຂໍ້ມູນທັງໝົດປົກປ້ອງສິດລະດັບຖານຂໍ້ມູນ",
            })}
          </div>
        </div>
      </section>

      {/* Right Login Card Panel (Desktop) & Rounded Sheet (Mobile) */}
      <section className="relative flex-1 flex flex-col items-center justify-center -mt-6 lg:mt-0 rounded-t-[28px] lg:rounded-none bg-gradient-to-br from-[#fafbfd] via-[#f4f7fc] to-[#ebf1f8] px-5 py-8 sm:px-8 lg:px-12 shadow-xl lg:shadow-none">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 hidden lg:block opacity-50"
          style={{
            backgroundImage:
              "radial-gradient(rgba(13, 75, 151, 0.08) 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }}
        />

        <div className="relative z-10 w-full max-w-[420px] animate-fade-up">
          <div className="lg:rounded-2xl lg:bg-white lg:border lg:border-slate-200/85 lg:shadow-[0_20px_50px_-15px_rgba(9,35,77,0.14)] overflow-hidden">
            {/* Gold-to-Royal-Blue Top Accent Bar */}
            <div className="hidden lg:block h-1.5 w-full bg-gradient-to-r from-amber-400 via-amber-300 to-[#0d4b97]" />

            <div className="lg:p-8 space-y-6">
              {/* University Crest & Identity */}
              <div className="flex items-center justify-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/logo.png"
                  alt={t.appName}
                  className="h-12 w-12 shrink-0 rounded-full bg-white object-cover shadow-sm ring-1 ring-slate-200"
                />
                <div className="text-left leading-tight">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    ĐẠI HỌC ĐÀ NẴNG
                  </p>
                  <p className="text-xs sm:text-[13px] font-extrabold uppercase tracking-wide text-[#0a3673]">
                    TRƯỜNG ĐẠI HỌC SƯ PHẠM
                  </p>
                </div>
              </div>

              {/* Greeting */}
              <div className="text-center space-y-1">
                <h2 className="text-2xl font-bold tracking-tight text-[#0a3673]">
                  {mode === "signin"
                    ? pickLang(lang, {
                        th: "ยินดีต้อนรับกลับมา",
                        vi: "Chào mừng trở lại",
                        en: "Welcome Back",
                        zh: "欢迎回来",
                        lo: "ຍິນດີຕ້ອນຮັບກັບຄືນ",
                      })
                    : pickLang(lang, {
                        th: "สมัครบัญชีนักศึกษา",
                        vi: "Đăng ký tài khoản sinh viên",
                        en: "Create Student Account",
                        zh: "注册学生账号",
                        lo: "ສະໝັກບັນຊີນັກສຶກສາ",
                      })}
                </h2>
                <p className="text-sm text-slate-500">
                  {mode === "signin"
                    ? pickLang(lang, {
                        th: "เข้าสู่ระบบจัดการหอพักนักศึกษา (KTX)",
                        vi: "Đăng nhập vào Hệ thống Quản lý Ký túc xá",
                        en: "Sign in to the Dormitory Management System",
                        zh: "登录学生宿舍综合管理系统",
                        lo: "ເຂົ້າສູ່ລະບົບຈັດການຫໍພັກນັກສຶກສາ (KTX)",
                      })
                    : pickLang(lang, {
                        th: "สร้างบัญชีส่วนตัวเพื่อดูข้อมูลห้องพัก ค่าไฟ/น้ำ และแจ้งซ่อม",
                        vi: "Tạo tài khoản riêng để xem thông tin phòng, điện/nước và báo hỏng",
                        en: "Register to view your room info, utility bills, and maintenance",
                        zh: "创建个人账号以查看房间信息、水电账单和报修",
                        lo: "ສ້າງບັນຊີສ່ວນຕົວເພື່ອເບິ່ງຂໍ້ມູນຫ້ອງພັກ ຄ່າໄຟ/ນ້ຳ ແລະ ແຈ້ງສ້ອມ",
                      })}
                </p>
              </div>

              {/* Sign In / Register Switch */}
              <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode("signin");
                    setSignupNotice(null);
                  }}
                  className={`rounded-lg py-2 text-xs font-semibold transition-all ${
                    mode === "signin"
                      ? "bg-white text-[#0a3673] shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {t.auth.signIn}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("signup");
                    setSignupNotice(null);
                  }}
                  className={`inline-flex items-center justify-center gap-1 rounded-lg py-2 text-xs font-semibold transition-all ${
                    mode === "signup"
                      ? "bg-white text-[#0a3673] shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  {pickLang(lang, {
                    th: "สมัครสมาชิก",
                    vi: "Đăng ký",
                    en: "Register",
                    zh: "注册",
                    lo: "ສະໝັກສະມາຊິກ",
                  })}
                </button>
              </div>

              {signupNotice && (
                <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
                  <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{signupNotice}</span>
                </div>
              )}

              {inactiveNotice && (
                <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                  <ShieldAlert className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{t.auth.inactiveAccount}</span>
                </div>
              )}

              {mode === "signin" ? (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label
                      htmlFor="login-email"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      {pickLang(lang, {
                        th: t.auth.email,
                        vi: "Tài khoản / Email",
                        en: "Account / Email",
                        zh: "账号 / 邮箱",
                        lo: "ບັນຊີ / ອີເມວ",
                      })}
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
                      <input
                        id="login-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="example@email.com"
                        className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:bg-white focus:border-[#0d4b97] focus:outline-none focus:ring-2 focus:ring-[#0d4b97]/15"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="login-password"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      {t.auth.password}
                    </label>
                    <div className="relative">
                      <Lock className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
                      <input
                        id="login-password"
                        type={showPassword ? "text" : "password"}
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={pickLang(lang, {
                          th: "กรอกรหัสผ่าน",
                          vi: "Nhập mật khẩu",
                          en: "Enter password",
                          zh: "请输入密码",
                          lo: "ປ້ອນລະຫັດຜ່ານ",
                        })}
                        className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:bg-white focus:border-[#0d4b97] focus:outline-none focus:ring-2 focus:ring-[#0d4b97]/15"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="absolute right-3 top-3 text-slate-400 hover:text-slate-600 transition-colors"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleForgotInfo}
                      className="text-xs font-semibold text-[#0d4b97] hover:text-[#083066] hover:underline"
                    >
                      {pickLang(lang, {
                        th: "ลืมรหัสผ่าน?",
                        vi: "Quên mật khẩu?",
                        en: "Forgot password?",
                        zh: "忘记密码？",
                        lo: "ລືມລະຫັດຜ່ານ?",
                      })}
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0d509e] text-sm font-semibold text-white shadow-md shadow-[#0d509e]/25 hover:bg-[#0a4182] active:scale-[0.99] disabled:opacity-50 transition-all"
                  >
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : null}
                    <span>{t.auth.signIn}</span>
                    {!submitting && <ArrowRight className="h-4 w-4" />}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleSignUp} className="space-y-3.5">
                  <div>
                    <label
                      htmlFor="signup-name"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      {t.auth.fullName} *
                    </label>
                    <div className="relative">
                      <User className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
                      <input
                        id="signup-name"
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder={pickLang(lang, {
                          th: "ชื่อ-นามสกุลนักศึกษา",
                          vi: "Họ và tên sinh viên",
                          en: "Full name",
                          zh: "学生姓名",
                          lo: "ຊື່ ແລະ ນາມສະກຸນນັກສຶກສາ",
                        })}
                        className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:bg-white focus:border-[#0d4b97] focus:outline-none focus:ring-2 focus:ring-[#0d4b97]/15"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="signup-code"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      {pickLang(lang, {
                        th: "รหัสนักศึกษา / เลขพาสปอร์ต (เพื่อเชื่อมห้องอัตโนมัติ)",
                        vi: "Mã SV / Số hộ chiếu (tự động liên kết phòng)",
                        en: "Student ID / Passport (auto-link room)",
                        zh: "学号 / 护照号（自动绑定房间）",
                        lo: "ລະຫັດນັກສຶກສາ / ເລກພາດສະປອດ (ເຊື່ອມຫ້ອງອັດຕະໂນມັດ)",
                      })}
                    </label>
                    <input
                      id="signup-code"
                      type="text"
                      value={studentCode}
                      onChange={(e) => setStudentCode(e.target.value)}
                      placeholder="PA0600320 / 3120224192"
                      className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 text-sm font-mono uppercase text-slate-900 placeholder:text-slate-400 transition-colors focus:bg-white focus:border-[#0d4b97] focus:outline-none focus:ring-2 focus:ring-[#0d4b97]/15"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="signup-email"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      {t.auth.email} *
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
                      <input
                        id="signup-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="example@email.com"
                        className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:bg-white focus:border-[#0d4b97] focus:outline-none focus:ring-2 focus:ring-[#0d4b97]/15"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="signup-password"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        {t.auth.password} *
                      </label>
                      <input
                        id="signup-password"
                        type={showPassword ? "text" : "password"}
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="≥ 6"
                        className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:bg-white focus:border-[#0d4b97] focus:outline-none focus:ring-2 focus:ring-[#0d4b97]/15"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="signup-confirm"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        {pickLang(lang, {
                          th: "ยืนยันรหัสผ่าน *",
                          vi: "Xác nhận mật khẩu *",
                          en: "Confirm Password *",
                          zh: "确认密码 *",
                          lo: "ຢືນຢັນລະຫັດຜ່ານ *",
                        })}
                      </label>
                      <input
                        id="signup-confirm"
                        type={showPassword ? "text" : "password"}
                        required
                        minLength={6}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="≥ 6"
                        className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:bg-white focus:border-[#0d4b97] focus:outline-none focus:ring-2 focus:ring-[#0d4b97]/15"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0d509e] text-sm font-semibold text-white shadow-md shadow-[#0d509e]/25 hover:bg-[#0a4182] active:scale-[0.99] disabled:opacity-50 transition-all"
                  >
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <UserPlus className="h-4 w-4" />
                    )}
                    <span>
                      {pickLang(lang, {
                        th: "สร้างบัญชีนักศึกษา",
                        vi: "Tạo tài khoản sinh viên",
                        en: "Create Student Account",
                        zh: "创建学生账号",
                        lo: "ສ້າງບັນຊີນັກສຶກສາ",
                      })}
                    </span>
                  </button>
                </form>
              )}

              {/* 5-Language Switcher & Install App */}
              <div className="pt-2 flex flex-col items-center gap-2.5">
                <LanguageSwitcher variant="pills" />
                <InstallAppButton compact />
                <p className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                  <ShieldCheck className="h-3 w-3 text-[#0d4b97]" />
                  <span>
                    {pickLang(lang, {
                      th: "นักศึกษาสมัครใช้งานได้เอง • ข้อมูลแยกสิทธิ์ระดับห้องพัก",
                      vi: "Sinh viên tự đăng ký • Dữ liệu phân quyền theo phòng",
                      en: "Student self-signup • Room-scoped data security",
                      zh: "学生自助注册 • 房间级数据权限隔离",
                      lo: "ນັກສຶກສາສະໝັກໃຊ້ງານໄດ້ເອງ • ຂໍ້ມູນແຍກສິດລະດັບຫ້ອງພັກ",
                    })}
                  </span>
                </p>
              </div>
            </div>
          </div>

          {/* Mobile Feature Summary Cards (shown below login form on small screens) */}
          <div className="mt-7 space-y-3 lg:hidden border-t border-slate-200/80 pt-5">
            {features.map((feat) => {
              const Icon = feat.icon;
              return (
                <div key={feat.title} className="flex items-start gap-3">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${feat.mobileAccent}`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-800">
                      {feat.title}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {feat.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
