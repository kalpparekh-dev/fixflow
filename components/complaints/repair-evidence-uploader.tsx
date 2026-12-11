"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { AuthAlert } from "@/components/auth/auth-alert";
import { createClient } from "@/lib/supabase/client";

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
]);
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_BATCH_FILES = 5;
const MAX_TOTAL_EVIDENCE = 10;

interface EvidenceImageItem {
  id: string;
  file: File;
  previewUrl: string;
  status: "ready" | "uploading" | "uploaded" | "error";
  error?: string;
}

interface RepairEvidenceUploaderProps {
  complaintId: string;
  existingEvidenceCount: number;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function RepairEvidenceUploader({
  complaintId,
  existingEvidenceCount,
}: RepairEvidenceUploaderProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewUrlsRef = useRef<string[]>([]);

  const [images, setImages] = useState<EvidenceImageItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const [stageLabel, setStageLabel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    const urls = previewUrlsRef.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  const remainingSlots = Math.max(
    0,
    MAX_TOTAL_EVIDENCE - existingEvidenceCount - images.length
  );

  function handleSelectFiles(event: ChangeEvent<HTMLInputElement>) {
    setError(null);
    setSuccess(null);

    const chosen = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (chosen.length === 0) return;

    const allowedCount = Math.min(remainingSlots, MAX_BATCH_FILES);
    if (allowedCount <= 0) {
      setError(
        `Maximum resolution evidence limit reached (${MAX_TOTAL_EVIDENCE} images per complaint).`
      );
      return;
    }

    const nextItems: EvidenceImageItem[] = [];
    for (const file of chosen.slice(0, allowedCount)) {
      const mime = file.type.toLowerCase();
      if (!ALLOWED_MIME_TYPES.has(mime)) {
        setError(
          `Unsupported file type for "${file.name}". Allowed: JPEG, PNG, WebP, or HEIC.`
        );
        continue;
      }
      if (file.size < 1 || file.size > MAX_FILE_BYTES) {
        setError(
          `File "${file.name}" exceeds the 10 MB size limit or is empty.`
        );
        continue;
      }

      const previewUrl = URL.createObjectURL(file);
      previewUrlsRef.current.push(previewUrl);
      nextItems.push({
        id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`,
        file,
        previewUrl,
        status: "ready",
      });
    }

    if (chosen.length > allowedCount) {
      setError(
        `Added ${nextItems.length} file(s). Up to ${MAX_BATCH_FILES} images can be queued at once (max ${MAX_TOTAL_EVIDENCE} total).`
      );
    }

    if (nextItems.length > 0) {
      setImages((prev) => [...prev, ...nextItems]);
    }
  }

  function removeItem(id: string) {
    setImages((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
  }

  async function handleUploadAll() {
    const queue = images.filter(
      (item) => item.status === "ready" || item.status === "error"
    );
    if (queue.length === 0 || uploading) return;

    setUploading(true);
    setError(null);
    setSuccess(null);

    const supabase = createClient();
    let uploadedCount = 0;
    let failedCount = 0;

    for (let idx = 0; idx < queue.length; idx += 1) {
      const item = queue[idx];
      setStageLabel(`Uploading evidence ${idx + 1} of ${queue.length}...`);
      setImages((prev) =>
        prev.map((img) =>
          img.id === item.id
            ? { ...img, status: "uploading", error: undefined }
            : img
        )
      );

      try {
        const mimeType = item.file.type.toLowerCase();
        const urlRes = await fetch(
          `/api/complaints/${complaintId}/attachments/upload-url`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              attachmentType: "repair_evidence",
              mimeType,
              sizeBytes: item.file.size,
            }),
          }
        );

        const urlPayload = (await urlRes.json()) as {
          bucket?: string;
          path?: string;
          token?: string;
          error?: string;
        };

        if (
          !urlRes.ok ||
          !urlPayload.bucket ||
          !urlPayload.path ||
          !urlPayload.token
        ) {
          throw new Error(
            urlPayload.error ?? "Failed to obtain signed upload URL"
          );
        }

        const { error: storageError } = await supabase.storage
          .from(urlPayload.bucket)
          .uploadToSignedUrl(urlPayload.path, urlPayload.token, item.file, {
            contentType: mimeType,
          });

        if (storageError) {
          throw new Error(storageError.message);
        }

        const registerRes = await fetch(
          `/api/complaints/${complaintId}/attachments`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              storagePath: urlPayload.path,
              attachmentType: "repair_evidence",
              mimeType,
              sizeBytes: item.file.size,
            }),
          }
        );

        if (!registerRes.ok) {
          const regPayload = (await registerRes.json()) as { error?: string };
          throw new Error(
            regPayload.error ?? "Failed to save resolution evidence metadata"
          );
        }

        uploadedCount += 1;
        setImages((prev) =>
          prev.map((img) =>
            img.id === item.id ? { ...img, status: "uploaded" } : img
          )
        );
      } catch (err) {
        failedCount += 1;
        const msg = err instanceof Error ? err.message : "Upload failed";
        setImages((prev) =>
          prev.map((img) =>
            img.id === item.id ? { ...img, status: "error", error: msg } : img
          )
        );
      }
    }

    setStageLabel(null);
    setUploading(false);

    if (uploadedCount > 0) {
      setSuccess(
        failedCount > 0
          ? `Uploaded ${uploadedCount} resolution image(s); ${failedCount} failed.`
          : `Uploaded ${uploadedCount} resolution evidence image(s).`
      );
      setImages((prev) => prev.filter((img) => img.status !== "uploaded"));
      router.refresh();
    } else if (failedCount > 0) {
      setError("Resolution evidence upload failed. Review the file status below.");
    }
  }

  return (
    <div className="rounded-2xl border border-light-grey bg-ivory/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-charcoal">
            Upload Resolution Evidence
          </h4>
          <p className="mt-0.5 text-xs text-charcoal-subtle">
            Attach before/after repair photos (JPEG, PNG, WebP, HEIC · up to 10 MB each · {existingEvidenceCount}/{MAX_TOTAL_EVIDENCE} uploaded).
          </p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic"
          multiple
          onChange={handleSelectFiles}
          disabled={uploading || remainingSlots <= 0}
          className="sr-only"
          aria-label="Select resolution evidence images"
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading || remainingSlots <= 0}
          className="inline-flex items-center rounded-full border border-light-grey bg-white px-4 py-2 text-xs font-medium text-charcoal transition-colors hover:border-sage hover:bg-pale-mint/50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Choose Photos
        </button>
      </div>

      {error && (
        <div className="mt-3">
          <AuthAlert variant="error" message={error} />
        </div>
      )}
      {success && (
        <div className="mt-3">
          <AuthAlert variant="success" message={success} />
        </div>
      )}
      {stageLabel && (
        <div className="mt-3">
          <AuthAlert variant="info" message={stageLabel} />
        </div>
      )}

      {images.length > 0 && (
        <div className="mt-4 space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {images.map((item) => (
              <div
                key={item.id}
                className="overflow-hidden rounded-2xl border border-light-grey bg-white"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.previewUrl}
                  alt={item.file.name}
                  className="h-32 w-full object-cover"
                />
                <div className="p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium text-charcoal">
                      {item.file.name}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-charcoal-subtle">
                      {formatFileSize(item.file.size)}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span
                      className={`text-[11px] font-medium ${
                        item.status === "error"
                          ? "text-[#7A2727]"
                          : item.status === "uploaded"
                            ? "text-sage-deep"
                            : "text-charcoal-muted"
                      }`}
                    >
                      {item.status === "ready" && "Ready to upload"}
                      {item.status === "uploading" && "Uploading..."}
                      {item.status === "uploaded" && "Uploaded"}
                      {item.status === "error" && (item.error ?? "Failed")}
                    </span>
                    {item.status !== "uploading" && (
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        className="text-[11px] font-medium text-charcoal-subtle underline hover:text-charcoal"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => void handleUploadAll()}
              disabled={uploading}
              className="inline-flex items-center rounded-full bg-charcoal px-5 py-2.5 text-xs font-medium text-white transition-colors hover:bg-charcoal/90 disabled:opacity-50"
            >
              {uploading ? "Uploading Evidence..." : "Upload Resolution Evidence"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
