"use client";

import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Images,
  Loader2,
  Upload,
  X,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { pickLang, useI18n } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";
import {
  compressImageForUpload,
  extractDormFilePath,
  formatBytes,
} from "@/lib/image";
import { updateMember } from "@/services";
import type { Member } from "@/types/database";

interface MatchedPhoto {
  id: string;
  file: File;
  codeGuess: string;
  member: Member | null;
  status: "pending" | "uploading" | "done" | "error";
  detail?: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  members: Member[];
  onUploaded: (count: number) => void;
}

function guessCodeFromFilename(filename: string): string {
  const stem = filename.replace(/\.[^.]+$/, "").trim();
  // Match common prefixes like "PA0600320_photo", "3120224192", "P2798159-1"
  const token = stem.split(/[\s_-]+/)[0] ?? stem;
  return token.toUpperCase().replace(/[^A-Z0-9-]/g, "");
}

export function BulkPhotoUploadModal({ open, onClose, members, onUploaded }: Props) {
  const { lang } = useI18n();
  const inputRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<MatchedPhoto[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [running, setRunning] = useState(false);
  const [totalSaved, setTotalSaved] = useState(0);
  const [doneCount, setDoneCount] = useState(0);

  const memberByCode = useMemo(() => {
    const map = new Map<string, Member>();
    for (const m of members) {
      map.set(m.student_code.trim().toUpperCase(), m);
    }
    return map;
  }, [members]);

  const addFiles = useCallback(
    (fileList: FileList | File[]) => {
      const incoming = Array.from(fileList).filter((f) => f.type.startsWith("image/"));
      if (incoming.length === 0) return;

      const next: MatchedPhoto[] = incoming.map((file, i) => {
        const codeGuess = guessCodeFromFilename(file.name);
        const exact = memberByCode.get(codeGuess) ?? null;
        // Also try matching exact full stem if no hyphen split match
        const fullStem = file.name.replace(/\.[^.]+$/, "").trim().toUpperCase();
        const member = exact ?? memberByCode.get(fullStem) ?? null;
        return {
          id: `${Date.now()}-${i}-${file.name}`,
          file,
          codeGuess,
          member,
          status: "pending",
        };
      });

      setItems((prev) => [...prev, ...next]);
    },
    [memberByCode]
  );

  const handleClose = () => {
    if (running) return;
    setItems([]);
    setTotalSaved(0);
    setDoneCount(0);
    onClose();
  };

  const matchedPending = items.filter((i) => i.member && i.status === "pending");

  const handleUploadAll = async () => {
    const supabase = createClient();
    if (!supabase || matchedPending.length === 0) return;

    setRunning(true);
    setDoneCount(0);
    setTotalSaved(0);

    let success = 0;
    let savedBytes = 0;
    const queue = [...matchedPending];
    const concurrency = 4;

    const worker = async () => {
      while (queue.length > 0) {
        const item = queue.shift();
        if (!item || !item.member) break;

        setItems((prev) =>
          prev.map((x) => (x.id === item.id ? { ...x, status: "uploading" } : x))
        );

        try {
          const compressed = await compressImageForUpload(item.file, {
            maxSize: 512,
            squareCrop: true,
            quality: 0.82,
          });
          savedBytes += Math.max(0, compressed.originalBytes - compressed.compressedBytes);

          const ext = compressed.file.name.split(".").pop() || "webp";
          const safeCode = item.member.student_code.replace(/[^a-zA-Z0-9_-]/g, "_");
          const path = `avatars/members/${safeCode}-${Date.now()}.${ext}`;

          const { error: uploadErr } = await supabase.storage
            .from("dorm-files")
            .upload(path, compressed.file, {
              upsert: true,
              cacheControl: "31536000",
              contentType: compressed.file.type,
            });
          if (uploadErr) throw uploadErr;

          const { data: urlData } = supabase.storage
            .from("dorm-files")
            .getPublicUrl(path);
          const oldPath = extractDormFilePath(item.member.avatar_url);

          await updateMember(item.member.id, { avatar_url: urlData.publicUrl });

          // Clean up previous avatar file silently if it belonged to dorm-files/avatars
          if (oldPath && oldPath !== path && oldPath.startsWith("avatars/")) {
            supabase.storage.from("dorm-files").remove([oldPath]).catch(() => {});
          }

          success += 1;
          setDoneCount(success);
          setTotalSaved(savedBytes);
          setItems((prev) =>
            prev.map((x) =>
              x.id === item.id
                ? {
                    ...x,
                    status: "done",
                    detail: `${formatBytes(compressed.originalBytes)} → ${formatBytes(compressed.compressedBytes)}`,
                  }
                : x
            )
          );
        } catch (err) {
          setItems((prev) =>
            prev.map((x) =>
              x.id === item.id
                ? {
                    ...x,
                    status: "error",
                    detail: err instanceof Error ? err.message : "Upload failed",
                  }
                : x
            )
          );
        }
      }
    };

    await Promise.all(
      Array.from({ length: Math.min(concurrency, queue.length) }, () => worker())
    );

    setRunning(false);
    if (success > 0) {
      onUploaded(success);
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={pickLang(lang, {
        th: "อัปโหลดรูปโปรไฟล์นักศึกษาหลายรูปพร้อมกัน",
        vi: "Tải lên hàng loạt ảnh đại diện sinh viên",
        en: "Bulk Upload Student Profile Photos",
        zh: "批量上传学生头像",
        lo: "ອັບໂຫຼດຮູບໂປຣໄຟລ໌ນັກສຶກສາຫຼາຍຮູບພ້ອມກັນ",
      })}
      subtitle={pickLang(lang, {
        th: "ตั้งชื่อไฟล์เป็นรหัสนักศึกษาหรือเลขพาสปอร์ต เช่น PA0600320.jpg หรือ 3120224192.png (ระบบบีบอัดเป็น WebP อัตโนมัติ จุได้หลายหมื่นรูป)",
        vi: "Đặt tên file theo mã SV hoặc số hộ chiếu (VD: PA0600320.jpg). Hệ thống tự nén sang WebP siêu nhẹ.",
        en: "Name files by Student ID or Passport (e.g. PA0600320.jpg). Photos are auto-compressed to WebP for massive capacity.",
        zh: "以学号或护照号命名文件（如 PA0600320.jpg），系统自动压缩为 WebP 超轻量格式。",
        lo: "ຕັ້ງຊື່ໄຟລ໌ເປັນລະຫັດນັກສຶກສາ ຫຼື ເລກພາດສະປອດ ເຊັ່ນ PA0600320.jpg (ລະບົບບີບອັດເປັນ WebP ອັດຕະໂນມັດ)",
      })}
      maxWidth="lg"
    >
      <div className="space-y-4">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            if (e.dataTransfer.files) addFiles(e.dataTransfer.files);
          }}
          onClick={() => inputRef.current?.click()}
          className={`cursor-pointer rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
            dragOver
              ? "border-navy-600 bg-navy-50"
              : "border-slate-300 bg-slate-50/70 hover:border-navy-400 hover:bg-slate-50"
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) addFiles(e.target.files);
              if (inputRef.current) inputRef.current.value = "";
            }}
          />
          <Images className="mx-auto h-8 w-8 text-navy-600 mb-2" />
          <p className="text-sm font-semibold text-slate-800">
            {pickLang(lang, {
              th: "ลากรูปภาพหลายรูปมาวางที่นี่ หรือคลิกเพื่อเลือกไฟล์",
              vi: "Kéo thả nhiều ảnh vào đây hoặc nhấn để chọn file",
              en: "Drag & drop multiple photos here, or click to select files",
              zh: "将多张图片拖放到此处，或点击选择文件",
              lo: "ລາກຮູບພາບຫຼາຍຮູບມາວາງທີ່ນີ້ ຫຼື ຄລິກເພື່ອເລືອກໄຟລ໌",
            })}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {pickLang(lang, {
              th: "รองรับ JPG / PNG / WEBP สูงสุด 15 MB/รูป → ย่อเป็น 512×512 WebP (~30 KB/รูป)",
              vi: "Hỗ trợ JPG / PNG / WEBP tối đa 15 MB/ảnh → tự nén 512×512 WebP (~30 KB/ảnh)",
              en: "Supports JPG / PNG / WEBP up to 15 MB each → auto-resized to 512×512 WebP (~30 KB)",
              zh: "支持 JPG / PNG / WEBP（单张最大 15 MB）→ 自动压缩为 512×512 WebP（约 30 KB）",
              lo: "ຮອງຮັບ JPG / PNG / WEBP ສູງສຸດ 15 MB/ຮູບ → ຫຍໍ້ເປັນ 512×512 WebP (~30 KB/ຮູບ)",
            })}
          </p>
        </div>

        {items.length > 0 && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="navy">{items.length} files</Badge>
                <Badge variant="emerald">
                  {matchedPending.length}{" "}
                  {pickLang(lang, {
                    th: "จับคู่แล้ว",
                    vi: "đã khớp",
                    en: "matched",
                    zh: "已匹配",
                    lo: "ຈັບຄູ່ແລ້ວ",
                  })}
                </Badge>
                {doneCount > 0 && (
                  <Badge variant="sky">
                    ✓ {doneCount} · Saved {formatBytes(totalSaved)}
                  </Badge>
                )}
              </div>
              {!running && (
                <button
                  type="button"
                  onClick={() => setItems([])}
                  className="text-slate-500 hover:text-rose-600 font-medium"
                >
                  {pickLang(lang, {
                    th: "ล้างรายการ",
                    vi: "Xóa danh sách",
                    en: "Clear list",
                    zh: "清空列表",
                    lo: "ລ້າງລາຍການ",
                  })}
                </button>
              )}
            </div>

            <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-mono font-semibold text-slate-800 truncate">
                      {item.file.name}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {item.member
                        ? `${item.member.student_code} · ${item.member.full_name}`
                        : pickLang(lang, {
                            th: `ไม่พบรหัสนักศึกษา "${item.codeGuess}"`,
                            vi: `Không tìm thấy mã "${item.codeGuess}"`,
                            en: `No member matching "${item.codeGuess}"`,
                            zh: `未找到匹配学号 "${item.codeGuess}"`,
                            lo: `ບໍ່ພົບລະຫັດ "${item.codeGuess}"`,
                          })}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {item.detail && (
                      <span className="text-[10px] font-mono text-slate-500">
                        {item.detail}
                      </span>
                    )}
                    {item.status === "uploading" && (
                      <Loader2 className="h-4 w-4 animate-spin text-navy-600" />
                    )}
                    {item.status === "done" && (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    )}
                    {item.status === "error" && (
                      <AlertCircle className="h-4 w-4 text-rose-600" />
                    )}
                    {item.status === "pending" && !item.member && (
                      <Badge variant="rose">No match</Badge>
                    )}
                    {item.status === "pending" && !running && (
                      <button
                        type="button"
                        onClick={() =>
                          setItems((prev) => prev.filter((x) => x.id !== item.id))
                        }
                        aria-label="Remove"
                        className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={handleClose} disabled={running}>
            {pickLang(lang, {
              th: "ปิด",
              vi: "Đóng",
              en: "Close",
              zh: "关闭",
              lo: "ປິດ",
            })}
          </Button>
          <Button
            type="button"
            disabled={running || matchedPending.length === 0}
            onClick={handleUploadAll}
          >
            {running ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            {running
              ? pickLang(lang, {
                  th: `กำลังอัปโหลด (${doneCount}/${matchedPending.length + doneCount})...`,
                  vi: `Đang tải lên (${doneCount})...`,
                  en: `Uploading (${doneCount})...`,
                  zh: `上传中 (${doneCount})...`,
                  lo: `ກຳລັງອັບໂຫຼດ (${doneCount})...`,
                })
              : pickLang(lang, {
                  th: `อัปโหลดทั้งหมด (${matchedPending.length} รูป)`,
                  vi: `Tải lên tất cả (${matchedPending.length} ảnh)`,
                  en: `Upload All (${matchedPending.length})`,
                  zh: `全部上传 (${matchedPending.length})`,
                  lo: `ອັບໂຫຼດທັງໝົດ (${matchedPending.length} ຮູບ)`,
                })}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
