"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { AuthAlert } from "@/components/auth/auth-alert";
import { FeatureIcon } from "@/components/icons";
import type {
  DepartmentOption,
  LocationOption,
  QrReportLocationContext,
} from "@/lib/dashboard/complaints";
import { createClient } from "@/lib/supabase/client";

const CATEGORY_OPTIONS = [
  { value: "general", label: "General Maintenance" },
  { value: "plumbing", label: "Plumbing" },
  { value: "electrical", label: "Electrical" },
  { value: "hvac", label: "HVAC / Cooling" },
  { value: "carpentry", label: "Carpentry" },
  { value: "it_network", label: "IT & Network" },
  { value: "housekeeping", label: "Housekeeping" },
  { value: "security", label: "Security" },
] as const;

const PRIORITY_OPTIONS = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
] as const;

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
]);
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_FILES = 5;

interface SelectedImageItem {
  id: string;
  file: File;
  previewUrl: string;
  status: "ready" | "uploading" | "uploaded" | "error";
  error?: string;
}

interface AiSuggestionState {
  category: string;
  priority: string;
  confidence: number;
  summary: string;
  explanation?: string;
  priorityRationale?: string;
  safetyAdvisory?: string;
  recommendedDepartment?: {
    id: string | null;
    name: string | null;
    code: string | null;
    reason: string;
    manualAssignmentRequired: boolean;
  };
  usedAi: boolean;
}

interface DuplicateSuggestionItem {
  complaintId: string;
  ticketCode: string;
  title: string;
  status: string;
  category: string;
  score: number;
  reason: string;
}

interface ReportComplaintFormProps {
  departments: DepartmentOption[];
  locations: LocationOption[];
  qrContext?: QrReportLocationContext | null;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ReportComplaintForm({
  departments,
  locations,
  qrContext = null,
}: ReportComplaintFormProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewUrlsRef = useRef<string[]>([]);

  const isQrFlow = Boolean(qrContext);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("general");
  const [priority, setPriority] = useState("medium");
  const [departmentId, setDepartmentId] = useState("");
  const [locationId, setLocationId] = useState(qrContext?.location.id ?? "");
  const effectiveLocationId = qrContext ? qrContext.location.id : locationId;
  const [images, setImages] = useState<SelectedImageItem[]>([]);

  const [aiLoading, setAiLoading] = useState(false);
  const [aiSuggestion, setAiSuggestion] = useState<AiSuggestionState | null>(
    null
  );
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [duplicateMatches, setDuplicateMatches] = useState<
    DuplicateSuggestionItem[]
  >([]);
  const [duplicateNote, setDuplicateNote] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitStage, setSubmitStage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [createdTicket, setCreatedTicket] = useState<{
    id: string;
    ticketCode: string;
  } | null>(null);

  useEffect(() => {
    const urls = previewUrlsRef.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  function handleFileSelection(event: ChangeEvent<HTMLInputElement>) {
    setFormError(null);
    const chosen = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (chosen.length === 0) return;

    const remaining = MAX_FILES - images.length;
    if (remaining <= 0) {
      setFormError(`You can attach up to ${MAX_FILES} images per complaint.`);
      return;
    }

    const nextItems: SelectedImageItem[] = [];
    for (const file of chosen.slice(0, remaining)) {
      const mime = file.type.toLowerCase();
      if (!ALLOWED_MIME_TYPES.has(mime)) {
        setFormError(
          `Unsupported file type for "${file.name}". Allowed: JPEG, PNG, WebP, or HEIC.`
        );
        continue;
      }
      if (file.size < 1 || file.size > MAX_FILE_BYTES) {
        setFormError(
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

    if (chosen.length > remaining) {
      setFormError(`Only the first ${remaining} image(s) were added (max ${MAX_FILES}).`);
    }

    if (nextItems.length > 0) {
      setImages((prev) => [...prev, ...nextItems]);
    }
  }

  function removeImage(id: string) {
    setImages((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
  }

  async function handleAiClassify() {
    setAiNotice(null);
    const trimmedTitle = title.trim();
    const trimmedDesc = description.trim();

    if (trimmedTitle.length < 3 || trimmedDesc.length < 5) {
      setAiNotice(
        "Enter at least 3 characters for the title and 5 characters for the description to get AI suggestions."
      );
      return;
    }

    setAiLoading(true);
    try {
      const [classifyRes, dupRes] = await Promise.all([
        fetch("/api/ai/classify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: trimmedTitle,
            description: trimmedDesc,
          }),
        }),
        fetch("/api/ai/duplicates", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: trimmedTitle,
            description: trimmedDesc,
            category,
            departmentId: departmentId || null,
            locationId: effectiveLocationId || null,
          }),
        }).catch(() => null),
      ]);

      const payload = (await classifyRes.json()) as {
        classification?: AiSuggestionState;
        error?: string;
      };

      if (!classifyRes.ok || !payload.classification) {
        setAiNotice(
          payload.error
            ? `AI suggestions unavailable (${payload.error}). You can still choose a category and priority manually.`
            : "AI suggestions are temporarily unavailable. You can still select category and priority manually."
        );
        return;
      }

      const suggestion = payload.classification;
      setAiSuggestion(suggestion);
      setCategory(suggestion.category);
      setPriority(suggestion.priority);
      if (
        !departmentId &&
        suggestion.recommendedDepartment?.id &&
        departments.some((d) => d.id === suggestion.recommendedDepartment?.id)
      ) {
        setDepartmentId(suggestion.recommendedDepartment.id);
      }

      if (dupRes && dupRes.ok) {
        const dupPayload = (await dupRes.json().catch(() => ({}))) as {
          duplicates?: {
            matches?: DuplicateSuggestionItem[];
            advisoryNote?: string;
          };
        };
        setDuplicateMatches(dupPayload.duplicates?.matches ?? []);
        setDuplicateNote(dupPayload.duplicates?.advisoryNote ?? null);
      }
    } catch {
      setAiNotice(
        "AI classification service could not be reached. You can still submit your complaint manually."
      );
    } finally {
      setAiLoading(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || createdTicket) return;

    setFormError(null);
    const trimmedTitle = title.trim();
    const trimmedDesc = description.trim();

    if (trimmedTitle.length < 3 || trimmedTitle.length > 160) {
      setFormError("Complaint title must be between 3 and 160 characters.");
      return;
    }
    if (trimmedDesc.length < 5 || trimmedDesc.length > 4000) {
      setFormError("Detailed description must be between 5 and 4000 characters.");
      return;
    }

    setSubmitting(true);
    setSubmitStage("Creating complaint ticket...");

    try {
      const createRes = await fetch("/api/complaints", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: trimmedTitle,
          description: trimmedDesc,
          category,
          priority,
          departmentId: departmentId || null,
          locationId: effectiveLocationId || null,
          source: qrContext ? "qr" : "web",
          ...(qrContext ? { qrToken: qrContext.token } : {}),
        }),
      });

      const createPayload = (await createRes.json()) as {
        complaint?: { id: string; ticket_code: string };
        error?: string;
      };

      if (!createRes.ok || !createPayload.complaint) {
        setFormError(
          createPayload.error ?? "Unable to submit complaint. Please try again."
        );
        setSubmitStage(null);
        setSubmitting(false);
        return;
      }

      const complaint = createPayload.complaint;
      setCreatedTicket({ id: complaint.id, ticketCode: complaint.ticket_code });

      if (images.length > 0) {
        const supabase = createClient();
        let uploadFailureCount = 0;

        for (let idx = 0; idx < images.length; idx += 1) {
          const item = images[idx];
          setSubmitStage(
            `Uploading image ${idx + 1} of ${images.length}...`
          );
          setImages((prev) =>
            prev.map((img) =>
              img.id === item.id ? { ...img, status: "uploading" } : img
            )
          );

          try {
            const urlRes = await fetch(
              `/api/complaints/${complaint.id}/attachments/upload-url`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  attachmentType: "complaint_photo",
                  mimeType: item.file.type.toLowerCase(),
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
                contentType: item.file.type.toLowerCase(),
              });

            if (storageError) {
              throw new Error(storageError.message);
            }

            const registerRes = await fetch(
              `/api/complaints/${complaint.id}/attachments`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  storagePath: urlPayload.path,
                  attachmentType: "complaint_photo",
                  mimeType: item.file.type.toLowerCase(),
                  sizeBytes: item.file.size,
                }),
              }
            );

            if (!registerRes.ok) {
              const regPayload = (await registerRes.json()) as { error?: string };
              throw new Error(
                regPayload.error ?? "Failed to save attachment metadata"
              );
            }

            setImages((prev) =>
              prev.map((img) =>
                img.id === item.id ? { ...img, status: "uploaded" } : img
              )
            );
          } catch (err) {
            uploadFailureCount += 1;
            const message =
              err instanceof Error ? err.message : "Upload failed";
            setImages((prev) =>
              prev.map((img) =>
                img.id === item.id
                  ? { ...img, status: "error", error: message }
                  : img
              )
            );
          }
        }

        if (uploadFailureCount > 0) {
          setSubmitStage(null);
          setFormError(
            `Complaint ${complaint.ticket_code} was created, but ${uploadFailureCount} attachment(s) failed to upload. You can open the complaint details page now.`
          );
          setSubmitting(false);
          return;
        }
      }

      setSubmitStage("Complaint submitted! Redirecting...");
      router.push(
        `/dashboard/complaints/${complaint.id}?created=${encodeURIComponent(complaint.ticket_code)}`
      );
      router.refresh();
    } catch {
      setFormError("Network error while submitting complaint. Please try again.");
      setSubmitStage(null);
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {createdTicket && (
        <div className="rounded-3xl border border-sage bg-pale-mint/70 p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold tracking-wider text-sage-deep uppercase">
                Complaint Recorded
              </p>
              <h2 className="mt-1 text-lg font-semibold text-charcoal">
                Ticket {createdTicket.ticketCode} created successfully
              </h2>
            </div>
            <Link
              href={`/dashboard/complaints/${createdTicket.id}?created=${encodeURIComponent(createdTicket.ticketCode)}`}
              className="inline-flex items-center rounded-full bg-charcoal px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-charcoal/90"
            >
              Open Complaint Details
            </Link>
          </div>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        noValidate
        className="space-y-6 rounded-3xl border border-light-grey bg-white p-6 shadow-[0_12px_32px_-20px_rgba(35,40,36,0.1)] sm:p-8"
      >
        <div className="border-b border-light-grey pb-5">
          <h2 className="text-xl font-semibold tracking-tight text-charcoal">
            Submit a Maintenance Complaint
          </h2>
          <p className="mt-1.5 text-sm text-charcoal-muted">
            Provide clear details so your organization&apos;s maintenance team can
            route and resolve the issue quickly.
          </p>
        </div>

        {qrContext && (
          <div className="rounded-2xl border border-sage bg-pale-mint/55 p-4 sm:p-5">
            <input type="hidden" name="source" value="qr" />
            <input type="hidden" name="locationId" value={qrContext.location.id} />
            <input type="hidden" name="qrToken" value={qrContext.token} />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold tracking-wider text-sage-deep uppercase">
                QR-Verified Location
              </p>
              <span className="rounded-full border border-sage bg-white px-3 py-0.5 text-[11px] font-medium text-charcoal">
                Locked from QR scan
              </span>
            </div>
            <p className="mt-2 text-base font-semibold text-charcoal">
              {qrContext.location.name}
            </p>
            <dl className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1 text-xs text-charcoal-muted sm:grid-cols-2">
              <div>
                <dt className="inline font-medium text-charcoal">Organization: </dt>
                <dd className="inline">{qrContext.organizationName}</dd>
              </div>
              {qrContext.location.building && (
                <div>
                  <dt className="inline font-medium text-charcoal">Building: </dt>
                  <dd className="inline">{qrContext.location.building}</dd>
                </div>
              )}
              {qrContext.location.floor && (
                <div>
                  <dt className="inline font-medium text-charcoal">Floor: </dt>
                  <dd className="inline">{qrContext.location.floor}</dd>
                </div>
              )}
              {qrContext.location.roomCode && (
                <div>
                  <dt className="inline font-medium text-charcoal">Room: </dt>
                  <dd className="inline">{qrContext.location.roomCode}</dd>
                </div>
              )}
            </dl>
          </div>
        )}

        {formError && <AuthAlert variant="error" message={formError} />}
        {submitStage && !formError && (
          <AuthAlert variant="info" message={submitStage} />
        )}

        <div>
          <label
            htmlFor="complaint-title"
            className="block text-sm font-medium text-charcoal"
          >
            Complaint title <span className="text-[#7A2727]">*</span>
          </label>
          <input
            id="complaint-title"
            name="title"
            type="text"
            required
            maxLength={160}
            disabled={submitting || Boolean(createdTicket)}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Overhead pipe leak near washbasin"
            className="mt-1.5 block w-full rounded-xl border border-light-grey bg-ivory/60 px-3.5 py-2.5 text-sm text-charcoal placeholder:text-charcoal-subtle/70 transition-colors focus:border-sage focus:bg-white focus:outline-none disabled:opacity-60"
          />
          <p className="mt-1 text-xs text-charcoal-subtle">
            {title.trim().length}/160 characters
          </p>
        </div>

        <div>
          <label
            htmlFor="complaint-description"
            className="block text-sm font-medium text-charcoal"
          >
            Detailed description <span className="text-[#7A2727]">*</span>
          </label>
          <textarea
            id="complaint-description"
            name="description"
            rows={4}
            required
            maxLength={4000}
            disabled={submitting || Boolean(createdTicket)}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe what happened, how urgent it is, and any helpful landmarks or room details..."
            className="mt-1.5 block w-full rounded-xl border border-light-grey bg-ivory/60 px-3.5 py-2.5 text-sm text-charcoal placeholder:text-charcoal-subtle/70 transition-colors focus:border-sage focus:bg-white focus:outline-none disabled:opacity-60"
          />
          <p className="mt-1 text-xs text-charcoal-subtle">
            {description.trim().length}/4000 characters
          </p>
        </div>

        {/* AI-assisted classification block */}
        <div className="rounded-2xl border border-sage/60 bg-pale-mint/45 p-4 sm:p-5">
          <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white text-charcoal border border-sage/50">
                <FeatureIcon name="spark" className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-semibold text-charcoal">
                  AI Category &amp; Priority Assistant
                </p>
                <p className="text-xs text-charcoal-muted">
                  Request AI-generated suggestions from your description, then
                  review or edit before submitting.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleAiClassify}
              disabled={aiLoading || submitting || Boolean(createdTicket)}
              className="shrink-0 rounded-full border border-sage bg-white px-4 py-2 text-xs font-semibold text-charcoal transition-colors hover:bg-cream disabled:cursor-not-allowed disabled:opacity-60"
            >
              {aiLoading ? "Analyzing..." : "Suggest with AI"}
            </button>
          </div>

          {aiNotice && (
            <p className="mt-3 rounded-xl border border-light-grey bg-white px-3.5 py-2.5 text-xs text-charcoal-muted">
              {aiNotice}
            </p>
          )}

          {aiSuggestion && (
            <div className="mt-3 space-y-2 rounded-xl border border-sage/50 bg-white px-4 py-3 text-xs text-charcoal">
              <p className="font-semibold">
                {aiSuggestion.usedAi
                  ? "AI-generated triage applied below (editable)"
                  : "Rule-based triage fallback applied below (editable)"}
              </p>
              <p className="text-charcoal-muted">
                Category:{" "}
                <strong className="text-charcoal">{aiSuggestion.category}</strong>{" "}
                · Priority:{" "}
                <strong className="text-charcoal">{aiSuggestion.priority}</strong>{" "}
                · Confidence:{" "}
                <span className="font-mono">
                  {Math.round(aiSuggestion.confidence * 100)}%
                </span>
              </p>
              {aiSuggestion.explanation && (
                <p className="text-charcoal-muted">{aiSuggestion.explanation}</p>
              )}
              {aiSuggestion.priorityRationale && (
                <p className="text-charcoal-muted">
                  Priority signal: {aiSuggestion.priorityRationale}
                </p>
              )}
              {aiSuggestion.recommendedDepartment && (
                <p className="text-charcoal-muted">
                  Department recommendation:{" "}
                  <strong className="text-charcoal">
                    {aiSuggestion.recommendedDepartment.name ??
                      "Manual assignment recommended"}
                  </strong>{" "}
                  — {aiSuggestion.recommendedDepartment.reason}
                </p>
              )}
              {aiSuggestion.safetyAdvisory && (
                <p className="text-[11px] text-charcoal-subtle">
                  {aiSuggestion.safetyAdvisory}
                </p>
              )}
            </div>
          )}

          {duplicateMatches.length > 0 && (
            <div className="mt-3 space-y-2 rounded-xl border border-[#E3C9B6] bg-[#FAF1EA] px-4 py-3 text-xs text-charcoal">
              <p className="font-semibold">
                Possible Similar Complaints ({duplicateMatches.length})
              </p>
              <ul className="space-y-1.5">
                {duplicateMatches.map((match) => (
                  <li
                    key={match.complaintId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-light-grey bg-white px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/dashboard/complaints/${match.complaintId}`}
                        className="font-semibold text-charcoal underline-offset-2 hover:underline"
                      >
                        {match.ticketCode}: {match.title}
                      </Link>
                      <p className="text-[11px] text-charcoal-muted">
                        Status: {match.status.replace(/_/g, " ")} · {match.reason}
                      </p>
                    </div>
                    <span className="font-mono text-[11px] text-charcoal-subtle">
                      {Math.round(match.score * 100)}% match
                    </span>
                  </li>
                ))}
              </ul>
              {duplicateNote && (
                <p className="text-[11px] text-charcoal-subtle">
                  {duplicateNote}
                </p>
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="complaint-category"
              className="block text-sm font-medium text-charcoal"
            >
              Category
            </label>
            <select
              id="complaint-category"
              name="category"
              disabled={submitting || Boolean(createdTicket)}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1.5 block w-full rounded-xl border border-light-grey bg-ivory/60 px-3.5 py-2.5 text-sm text-charcoal transition-colors focus:border-sage focus:bg-white focus:outline-none disabled:opacity-60"
            >
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="complaint-priority"
              className="block text-sm font-medium text-charcoal"
            >
              Priority
            </label>
            <select
              id="complaint-priority"
              name="priority"
              disabled={submitting || Boolean(createdTicket)}
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              className="mt-1.5 block w-full rounded-xl border border-light-grey bg-ivory/60 px-3.5 py-2.5 text-sm text-charcoal transition-colors focus:border-sage focus:bg-white focus:outline-none disabled:opacity-60"
            >
              {PRIORITY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="complaint-department"
              className="block text-sm font-medium text-charcoal"
            >
              Department (optional)
            </label>
            <select
              id="complaint-department"
              name="departmentId"
              disabled={submitting || Boolean(createdTicket)}
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="mt-1.5 block w-full rounded-xl border border-light-grey bg-ivory/60 px-3.5 py-2.5 text-sm text-charcoal transition-colors focus:border-sage focus:bg-white focus:outline-none disabled:opacity-60"
            >
              <option value="">Auto-assign based on category</option>
              {departments.map((dept) => (
                <option key={dept.id} value={dept.id}>
                  {dept.name} (SLA: {dept.slaHours}h)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="complaint-location"
              className="block text-sm font-medium text-charcoal"
            >
              {isQrFlow ? "Location (locked by QR code)" : "Location (optional)"}
            </label>
            {qrContext ? (
              <div
                id="complaint-location"
                aria-readonly="true"
                className="mt-1.5 flex w-full items-center justify-between gap-2 rounded-xl border border-sage/70 bg-pale-mint/35 px-3.5 py-2.5 text-sm text-charcoal"
              >
                <span className="truncate font-medium">
                  {qrContext.location.label}
                </span>
                <span className="shrink-0 rounded-full border border-sage/70 bg-white px-2.5 py-0.5 text-[11px] font-medium text-charcoal-muted">
                  Read-only
                </span>
              </div>
            ) : (
              <select
                id="complaint-location"
                name="locationId"
                disabled={submitting || Boolean(createdTicket)}
                value={locationId}
                onChange={(e) => setLocationId(e.target.value)}
                className="mt-1.5 block w-full rounded-xl border border-light-grey bg-ivory/60 px-3.5 py-2.5 text-sm text-charcoal transition-colors focus:border-sage focus:bg-white focus:outline-none disabled:opacity-60"
              >
                <option value="">
                  {locations.length > 0
                    ? "Select a location"
                    : "No active locations configured"}
                </option>
                {locations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.label}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Image attachments */}
        <div className="space-y-3 rounded-2xl border border-light-grey bg-cream/45 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-charcoal">
                Image attachments (optional)
              </p>
              <p className="text-xs text-charcoal-subtle">
                Up to {MAX_FILES} images (JPEG, PNG, WebP, HEIC · max 10 MB each).
                Stored privately for authorized facility staff.
              </p>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={
                submitting ||
                Boolean(createdTicket) ||
                images.length >= MAX_FILES
              }
              className="rounded-full border border-light-grey bg-white px-4 py-2 text-xs font-semibold text-charcoal transition-colors hover:border-sage hover:bg-pale-mint/50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Add images
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic"
              multiple
              onChange={handleFileSelection}
              className="hidden"
            />
          </div>

          {images.length > 0 && (
            <ul className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2">
              {images.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center gap-3 rounded-2xl border border-light-grey bg-white p-2.5"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.previewUrl}
                    alt={item.file.name}
                    className="h-14 w-14 shrink-0 rounded-xl border border-light-grey object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-charcoal">
                      {item.file.name}
                    </p>
                    <p className="text-[11px] text-charcoal-subtle">
                      {formatFileSize(item.file.size)} ·{" "}
                      {item.status === "ready" && "Ready"}
                      {item.status === "uploading" && "Uploading..."}
                      {item.status === "uploaded" && "Uploaded"}
                      {item.status === "error" && (
                        <span className="text-[#7A2727]">
                          {item.error ?? "Failed"}
                        </span>
                      )}
                    </p>
                  </div>
                  {item.status === "ready" && !submitting && (
                    <button
                      type="button"
                      onClick={() => removeImage(item.id)}
                      className="rounded-lg px-2 py-1 text-xs text-charcoal-muted hover:bg-cream hover:text-charcoal"
                    >
                      Remove
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex flex-col-reverse items-stretch justify-between gap-3 border-t border-light-grey pt-5 sm:flex-row sm:items-center">
          <Link
            href="/dashboard/reporter"
            className="inline-flex items-center justify-center rounded-full border border-light-grey bg-ivory px-5 py-2.5 text-sm font-medium text-charcoal transition-colors hover:border-sage hover:bg-cream"
          >
            Cancel
          </Link>

          <button
            type="submit"
            disabled={submitting || Boolean(createdTicket)}
            className="inline-flex items-center justify-center rounded-full bg-charcoal px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-charcoal/90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? submitStage ?? "Submitting..." : "Submit Complaint"}
          </button>
        </div>
      </form>
    </div>
  );
}
