import { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { QrCode, CheckCircle2, AlertCircle, UserCheck, Camera, X, ImageUp } from 'lucide-react';
import jsQR from 'jsqr';
import type { StoredDelegate } from '../types';

interface CheckInScannerProps {
  delegates: StoredDelegate[];
  onCheckIn: (delegateId: string, day: 'day1' | 'day2', value: boolean) => void;
}

export default function CheckInScanner({ delegates, onCheckIn }: CheckInScannerProps) {
  const [scanInput, setScanInput] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraOpen(false);
  }, []);

  useEffect(() => {
    if (!cameraOpen || !streamRef.current) return;
    let cancelled = false;
    const video = videoRef.current;
    const stream = streamRef.current;
    if (!video) return;

    video.srcObject = stream;

    const scanLoop = () => {
      if (cancelled) return;
      const v = videoRef.current;
      const canvas = canvasRef.current;
      if (!v || !canvas || !streamRef.current) return;

      if (v.readyState >= v.HAVE_CURRENT_DATA && v.videoWidth > 0 && v.videoHeight > 0) {
        canvas.width = v.videoWidth;
        canvas.height = v.videoHeight;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'attemptBoth',
          });
          if (code?.data) {
            setScanInput(code.data);
            stopCamera();
            return;
          }
        }
      }
      rafRef.current = requestAnimationFrame(scanLoop);
    };

    void video
      .play()
      .then(() => {
        if (!cancelled) {
          rafRef.current = requestAnimationFrame(scanLoop);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCameraError('Unable to start camera preview. Please allow camera access.');
          stopCamera();
        }
      });

    return () => {
      cancelled = true;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [cameraOpen, stopCamera]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const startCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera API is not supported in this browser. Please upload a QR image or paste the Pass ID.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
    } catch {
      setCameraError('Camera permission denied or no camera detected. You can upload a QR image or paste the Pass ID.');
      stopCamera();
    }
  };

  const handleQrImageUpload = (file: File | undefined) => {
    if (!file) return;
    setCameraError(null);
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'attemptBoth',
        });
        if (code?.data) {
          setScanInput(code.data);
        } else {
          setCameraError('No QR code detected in that image. Please try a clearer screenshot or paste the Pass ID.');
        }
      }
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setCameraError('Unable to read image file.');
    };
    img.src = url;
  };

  // Extract Pass ID whether volunteer enters raw ID or pastes scanned QR payload text
  const extractedId = useMemo(() => {
    const raw = scanInput.trim().toUpperCase();
    if (!raw) return '';
    const match = raw.match(/ETIMS27-[A-Z0-9]+-[0-9]{4}/);
    return match ? match[0] : raw;
  }, [scanInput]);

  const matchedDelegate = useMemo(() => {
    if (!extractedId) return null;
    return (
      delegates.find(
        (d) =>
          d.delegateId.toUpperCase() === extractedId ||
          (d.utrNumber && d.utrNumber.toUpperCase() === extractedId)
      ) || null
    );
  }, [delegates, extractedId]);

  const day1Count = delegates.filter((d) => d.checkedInDay1).length;
  const day2Count = delegates.filter((d) => d.checkedInDay2).length;

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E7E0D6] pb-4">
        <div>
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#7B1123] block">
            Event-Day Desk Verification (23–24 July 2027)
          </span>
          <h3 className="font-heading text-lg font-bold text-[#1C1917] mt-0.5">
            Delegate Pass Verifier &amp; Kit Check-In
          </h3>
        </div>
        <div className="flex items-center gap-2 text-xs font-mono">
          <span className="rounded-lg bg-[#FAF8F5] border border-[#E7E0D6] px-3 py-1.5 font-bold text-[#7B1123]">
            Day 1 Checked-In: {day1Count}
          </span>
          <span className="rounded-lg bg-[#FAF8F5] border border-[#E7E0D6] px-3 py-1.5 font-bold text-[#8C6D1F]">
            Day 2 Checked-In: {day2Count}
          </span>
        </div>
      </div>

      <div className="max-w-xl space-y-3">
        <label className="block text-xs font-mono font-bold uppercase text-[#57534E]">
          Scan QR Code or Paste / Type Pass ID / 12-Char UTR:
        </label>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <QrCode className="h-4 w-4 text-[#7B1123] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={scanInput}
              onChange={(e) => setScanInput(e.target.value)}
              placeholder="e.g. ETIMS27-FAC-3041 or paste full QR string"
              className="w-full rounded-xl border border-[#BF982E]/50 bg-[#FAF8F5] pl-10 pr-4 py-3 font-mono text-xs font-bold text-[#1C1917] focus:border-[#7B1123] focus:bg-white focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => (cameraOpen ? stopCamera() : void startCamera())}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-mono font-bold transition-all cursor-pointer shrink-0 border ${
              cameraOpen
                ? 'bg-[#1C1917] text-white border-[#1C1917] hover:bg-[#292524]'
                : 'bg-[#7B1123] text-white border-[#7B1123] hover:bg-[#5C1324] shadow-sm'
            }`}
          >
            {cameraOpen ? (
              <>
                <X className="h-4 w-4" />
                <span>Stop Camera</span>
              </>
            ) : (
              <>
                <Camera className="h-4 w-4 text-[#F3D993]" />
                <span>Scan with Camera</span>
              </>
            )}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              handleQrImageUpload(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-2 rounded-xl px-3.5 py-3 text-xs font-mono font-bold bg-[#FAF8F5] text-[#1C1917] border border-[#E7E0D6] hover:border-[#7B1123] transition-all cursor-pointer shrink-0"
            title="Upload QR code screenshot or photo"
          >
            <ImageUp className="h-4 w-4 text-[#7B1123]" />
            <span>Upload QR</span>
          </button>
        </div>

        {cameraError && (
          <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span>{cameraError}</span>
          </div>
        )}

        {cameraOpen && (
          <div className="relative overflow-hidden rounded-2xl border-2 border-[#7B1123]/40 bg-black">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full min-h-[240px] max-h-72 object-cover"
            />
            <canvas ref={canvasRef} className="hidden" />
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="h-44 w-44 rounded-2xl border-2 border-[#F3D993] shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
            </div>
            <div className="bg-[#1C1917]/90 px-3.5 py-2 text-center font-mono text-[11px] text-[#F3D993]">
              Point camera at delegate pass QR code
            </div>
          </div>
        )}
      </div>

      {extractedId && !matchedDelegate && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          <AlertCircle className="h-4 w-4 text-amber-700 shrink-0" />
          <span>No delegate record found matching <strong>{extractedId}</strong>.</span>
        </div>
      )}

      {matchedDelegate && (
        <div className="rounded-2xl border-2 border-[#BF982E]/60 bg-[#FAF8F5] p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="font-mono text-xs font-bold text-[#7B1123]">{matchedDelegate.delegateId}</span>
              <h4 className="font-heading text-xl font-black text-[#1C1917] mt-0.5">
                {matchedDelegate.fullName}
              </h4>
              <p className="text-xs text-[#57534E]">
                {matchedDelegate.institution} &bull; {matchedDelegate.category} ({matchedDelegate.feeAmount})
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-mono font-bold border ${
                matchedDelegate.utrVerified
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>{matchedDelegate.utrVerified ? 'UTR Verified' : 'Pending Finance Check'}</span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#E7E0D6]">
            <button
              type="button"
              onClick={() =>
                onCheckIn(matchedDelegate.delegateId, 'day1', !matchedDelegate.checkedInDay1)
              }
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold border cursor-pointer transition-all ${
                matchedDelegate.checkedInDay1
                  ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm'
                  : 'bg-white text-[#1C1917] border-[#E7E0D6] hover:border-[#7B1123]'
              }`}
            >
              <UserCheck className="h-4 w-4" />
              <span>{matchedDelegate.checkedInDay1 ? 'Day 1 Checked In (23 Jul)' : 'Mark Day 1 Check-In'}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onCheckIn(matchedDelegate.delegateId, 'day2', !matchedDelegate.checkedInDay2)
              }
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold border cursor-pointer transition-all ${
                matchedDelegate.checkedInDay2
                  ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm'
                  : 'bg-white text-[#1C1917] border-[#E7E0D6] hover:border-[#7B1123]'
              }`}
            >
              <UserCheck className="h-4 w-4" />
              <span>{matchedDelegate.checkedInDay2 ? 'Day 2 Checked In (24 Jul)' : 'Mark Day 2 Check-In'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
