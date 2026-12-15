"use client";

import { useEffect, useState } from "react";
import { AuthAlert } from "@/components/auth/auth-alert";
import { CloseIcon, FixFlowMark } from "@/components/icons";
import {
  buildLocationQrUrl,
  buildSafeQrFilename,
  generateQrPngDataUrl,
} from "@/lib/qr/qrcode";

export interface QrModalLocation {
  id: string;
  name: string;
  building: string | null;
  floor: string | null;
  roomCode: string | null;
  qrToken: string;
  isActive: boolean;
}

interface QrCodeModalProps {
  location: QrModalLocation;
  organizationName: string;
  serverAppBaseUrl: string;
  isProductionEnv: boolean;
  rotating: boolean;
  onRotateToken: (location: QrModalLocation) => Promise<void>;
  onClose: () => void;
}

export function QrCodeModal({
  location,
  organizationName,
  serverAppBaseUrl,
  isProductionEnv,
  rotating,
  onRotateToken,
  onClose,
}: QrCodeModalProps) {
  const browserOrigin =
    typeof window !== "undefined" ? window.location.origin : null;

  const urlResolution = location.isActive
    ? buildLocationQrUrl({
        token: location.qrToken,
        serverAppBaseUrl,
        browserOrigin,
        isProduction: isProductionEnv,
      })
    : {
        ok: false as const,
        error:
          "This location is inactive. Reactivate it before viewing, downloading, or printing its QR code.",
      };

  const qrUrl = urlResolution.ok ? urlResolution.url : null;
  const resolutionError = urlResolution.ok ? null : urlResolution.error;

  const [previewState, setPreviewState] = useState<{
    url: string;
    dataUrl: string | null;
    error: string | null;
  }>({
    url: "",
    dataUrl: null,
    error: null,
  });
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (!qrUrl) {
      return;
    }

    let cancelled = false;
    const targetUrl = qrUrl;

    void generateQrPngDataUrl(targetUrl, { width: 640, margin: 2 })
      .then((dataUrl) => {
        if (!cancelled) {
          setPreviewState({ url: targetUrl, dataUrl, error: null });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPreviewState({
            url: targetUrl,
            dataUrl: null,
            error: "Unable to render QR code preview image.",
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [qrUrl]);

  const activePreviewDataUrl =
    qrUrl && previewState.url === qrUrl ? previewState.dataUrl : null;
  const activePreviewError =
    qrUrl && previewState.url === qrUrl ? previewState.error : null;
  const isGeneratingPreview = Boolean(qrUrl) && previewState.url !== qrUrl;

  async function handleDownloadPng() {
    if (!qrUrl || downloading) return;
    setDownloading(true);
    setDownloadError(null);
    try {
      const highResPng = await generateQrPngDataUrl(qrUrl, {
        width: 1024,
        margin: 3,
      });
      const anchor = document.createElement("a");
      anchor.href = highResPng;
      anchor.download = buildSafeQrFilename(location.name, location.roomCode);
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
    } catch {
      setDownloadError("Unable to generate downloadable PNG image.");
    } finally {
      setDownloading(false);
    }
  }

  function handleCopyUrl() {
    if (!qrUrl) return;
    void navigator.clipboard?.writeText(qrUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handlePrintPoster() {
    if (!qrUrl || !activePreviewDataUrl) return;
    window.print();
  }

  const locationMetadata = [
    location.building,
    location.floor ? `Floor ${location.floor}` : null,
    location.roomCode ? `Room ${location.roomCode}` : null,
  ].filter(Boolean);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/35 p-4 backdrop-blur-xs print:static print:block print:bg-white print:p-0"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-light-grey bg-white p-6 shadow-2xl sm:p-8 print:max-h-none print:max-w-none print:overflow-visible print:border-0 print:p-0 print:shadow-none">
        {/* Interactive Modal Header (hidden during print) */}
        <div className="flex items-start justify-between gap-4 border-b border-light-grey pb-4 print:hidden">
          <div>
            <p className="text-xs font-semibold tracking-wider text-sage-deep uppercase">
              Location QR Code
            </p>
            <h3
              id="qr-modal-title"
              className="mt-1 text-lg font-semibold text-charcoal"
            >
              {location.name}
            </h3>
            <p className="mt-0.5 text-xs text-charcoal-muted">
              {locationMetadata.length > 0
                ? locationMetadata.join(" · ")
                : "Facility location"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR preview"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-light-grey bg-ivory text-charcoal transition-colors hover:border-sage hover:bg-cream"
          >
            <CloseIcon />
          </button>
        </div>

        {(resolutionError || activePreviewError || downloadError) && (
          <div className="mt-4 print:hidden">
            <AuthAlert
              variant="error"
              message={
                resolutionError ??
                activePreviewError ??
                downloadError ??
                "QR generation failed."
              }
            />
          </div>
        )}

        {/* Printable Poster Card (rendered on-screen AND formatted cleanly for @media print) */}
        {qrUrl && (
          <div
            id="fixflow-qr-print-sheet"
            className="mt-5 rounded-3xl border border-sage/60 bg-ivory p-6 text-center sm:p-8 print:m-0 print:flex print:min-h-[92vh] print:flex-col print:items-center print:justify-center print:rounded-3xl print:border-2 print:border-charcoal/20 print:bg-white print:p-10"
          >
            <div className="inline-flex items-center justify-center gap-2.5">
              <FixFlowMark className="h-9 w-9 shrink-0" />
              <div className="text-left">
                <p className="text-base font-semibold tracking-tight text-charcoal">
                  FixFlow
                </p>
                <p className="text-[11px] text-charcoal-subtle">
                  {organizationName}
                </p>
              </div>
            </div>

            <div className="mt-5">
              <h4 className="text-xl font-semibold text-charcoal sm:text-2xl print:text-3xl">
                {location.name}
              </h4>
              {locationMetadata.length > 0 && (
                <p className="mt-1 text-sm text-charcoal-muted print:text-base">
                  {locationMetadata.join(" · ")}
                </p>
              )}
            </div>

            <div className="mx-auto mt-6 inline-flex rounded-2xl border border-light-grey bg-white p-4 shadow-xs print:border-2 print:border-light-grey print:p-6 print:shadow-none">
              {isGeneratingPreview ? (
                <div
                  aria-busy="true"
                  className="h-56 w-56 animate-pulse rounded-xl bg-light-grey sm:h-64 sm:w-64"
                />
              ) : activePreviewDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- Data URL generated locally by qrcode library
                <img
                  src={activePreviewDataUrl}
                  alt={`QR code for ${location.name}`}
                  className="h-56 w-56 sm:h-64 sm:w-64 print:h-72 print:w-72"
                />
              ) : (
                <div className="flex h-56 w-56 items-center justify-center rounded-xl bg-cream/60 px-4 text-xs text-charcoal-muted sm:h-64 sm:w-64">
                  QR preview unavailable
                </div>
              )}
            </div>

            <p className="mt-5 inline-block rounded-full border border-sage/70 bg-pale-mint/70 px-4 py-1.5 text-sm font-semibold text-charcoal print:px-6 print:py-2 print:text-base">
              Scan to report a maintenance issue
            </p>
            <p className="mt-2 text-[11px] text-charcoal-subtle">
              Sign in with your organization account when prompted.
            </p>
          </div>
        )}

        {/* Destination URL & Actions (hidden during print) */}
        {qrUrl && (
          <div className="mt-5 space-y-4 print:hidden">
            <div>
              <label
                htmlFor="qr-encoded-url"
                className="block text-xs font-medium text-charcoal-muted"
              >
                Encoded Scan URL
              </label>
              <div className="mt-1.5 flex flex-col gap-2 sm:flex-row sm:items-center">
                <input
                  id="qr-encoded-url"
                  type="text"
                  readOnly
                  value={qrUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  onClick={(e) => e.currentTarget.select()}
                  className="w-full flex-1 rounded-xl border border-light-grey bg-ivory px-3 py-2 font-mono text-[11px] text-charcoal focus:border-sage focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="shrink-0 rounded-full border border-light-grey bg-ivory px-4 py-2 text-xs font-medium text-charcoal transition-colors hover:border-sage hover:bg-cream"
                >
                  {copied ? "Copied!" : "Copy QR URL"}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-light-grey pt-4">
              <button
                type="button"
                disabled={rotating}
                onClick={() => void onRotateToken(location)}
                className="rounded-full border border-light-grey bg-white px-4 py-2 text-xs font-medium text-charcoal-muted transition-colors hover:border-charcoal/40 hover:text-charcoal disabled:opacity-50"
              >
                {rotating ? "Rotating Token..." : "Rotate Token"}
              </button>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={!activePreviewDataUrl || downloading || rotating}
                  onClick={() => void handleDownloadPng()}
                  className="rounded-full border border-light-grey bg-ivory px-4 py-2 text-xs font-medium text-charcoal transition-colors hover:border-sage hover:bg-pale-mint/50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {downloading ? "Preparing PNG..." : "Download PNG"}
                </button>
                <button
                  type="button"
                  disabled={!activePreviewDataUrl || rotating}
                  onClick={handlePrintPoster}
                  className="rounded-full bg-charcoal px-5 py-2 text-xs font-medium text-white transition-colors hover:bg-charcoal/90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Print Poster
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
