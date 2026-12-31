"use client";

import React, { useEffect, useRef, useState } from "react";
import { Image as ImageIcon, Loader2, Upload, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { pickLang, useI18n } from "@/lib/i18n";
import {
  compressImageForUpload,
  extractDormFilePath,
  formatBytes,
} from "@/lib/image";
import { useToast } from "@/components/providers/ToastProvider";

interface ImageUploadProps {
  value: string;
  onChange: (url: string) => void;
  folder: "avatars" | "evidence";
  label?: string;
}

export function ImageUpload({
  value,
  onChange,
  folder,
  label,
}: ImageUploadProps) {
  const { t, lang } = useI18n();
  const { showToast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [sizeHint, setSizeHint] = useState<string | null>(null);

  useEffect(() => {
    setImgError(false);
  }, [value]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      showToast(
        pickLang(lang, {
          th: "กรุณาเลือกไฟล์รูปภาพที่ถูกต้อง",
          vi: "Vui lòng chọn tệp hình ảnh hợp lệ.",
          en: "Please select a valid image file.",
          zh: "请选择有效的图片文件。",
          lo: "ກະລຸນາເລືອກໄຟລ໌ຮູບພາບທີ່ຖືກຕ້ອງ",
        }),
        "error"
      );
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      showToast(
        pickLang(lang, {
          th: "ขนาดไฟล์รูปภาพต้องไม่เกิน 15 MB",
          vi: "Kích thước ảnh tối đa là 15MB.",
          en: "Image file size must not exceed 15 MB.",
          zh: "图片文件大小不能超过 15 MB。",
          lo: "ຂະໜາດໄຟລ໌ຮູບພາບຕ້ອງບໍ່ເກີນ 15 MB",
        }),
        "error"
      );
      return;
    }

    const supabase = createClient();
    if (!supabase) return;

    setUploading(true);
    try {
      const isAvatar = folder === "avatars";
      const compressed = await compressImageForUpload(file, {
        maxSize: isAvatar ? 512 : 1400,
        squareCrop: isAvatar,
        quality: isAvatar ? 0.82 : 0.8,
      });

      const ext = compressed.file.name.split(".").pop() || "webp";
      const filePath = `${folder}/${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}.${ext}`;

      const { error } = await supabase.storage
        .from("dorm-files")
        .upload(filePath, compressed.file, {
          upsert: true,
          cacheControl: "31536000",
          contentType: compressed.file.type,
        });

      if (error) {
        showToast(error.message, "error");
        return;
      }

      const oldPath = extractDormFilePath(value);
      const { data } = supabase.storage
        .from("dorm-files")
        .getPublicUrl(filePath);

      if (data?.publicUrl) {
        setImgError(false);
        setSizeHint(
          compressed.compressedBytes < compressed.originalBytes
            ? `${formatBytes(compressed.originalBytes)} → ${formatBytes(compressed.compressedBytes)}`
            : formatBytes(compressed.compressedBytes)
        );
        onChange(data.publicUrl);
        if (oldPath && oldPath !== filePath && oldPath.startsWith(`${folder}/`)) {
          supabase.storage.from("dorm-files").remove([oldPath]).catch(() => {});
        }
      }
    } catch {
      showToast(t.common.errorGeneric, "error");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className="space-y-2">
      {label && (
        <label className="block text-sm font-medium text-slate-700">
          {label}
        </label>
      )}
      <div className="flex items-center gap-3">
        <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 flex items-center justify-center">
          {value && !imgError ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={value}
                alt="Preview"
                loading="lazy"
                decoding="async"
                onError={() => setImgError(true)}
                className="h-full w-full object-cover"
              />
              <button
                type="button"
                aria-label="Remove image"
                onClick={() => {
                  setSizeHint(null);
                  onChange("");
                }}
                className="absolute right-0.5 top-0.5 rounded-full bg-slate-900/70 p-0.5 text-white hover:bg-slate-900"
              >
                <X className="h-3 w-3" />
              </button>
            </>
          ) : (
            <ImageIcon className="h-6 w-6 text-slate-400" />
          )}
        </div>

        <div className="flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              aria-label={label || t.common.uploadImage}
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={uploading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {uploading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              {t.common.uploadImage}
            </button>
            {sizeHint && (
              <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                WebP {sizeHint}
              </span>
            )}
          </div>
          <input
            type="url"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={t.common.imageUrlPlaceholder}
            className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs text-slate-700 focus:border-navy-600 focus:outline-none focus:ring-2 focus:ring-navy-100"
          />
        </div>
      </div>
    </div>
  );
}
