'use client';

import { useRef, useState } from 'react';
import { Camera, CheckCircle2, AlertCircle } from 'lucide-react';
import { STUDENT_PHOTO_STANDARDS } from '@/lib/students/standards';

export function PassportPhotoUploader({
  studentId,
  currentPhotoUrl,
  studentName,
  onUploaded,
}: {
  studentId?: string;
  currentPhotoUrl?: string | null;
  studentName: string;
  onUploaded: (photoUrl: string, photoPath: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  async function processAndUpload(file: File) {
    setErrorMsg('');
    setSuccessMsg('');

    if (!(STUDENT_PHOTO_STANDARDS.allowedMimes as readonly string[]).includes(file.type)) {
      setErrorMsg('Please select a JPEG, PNG, or WebP photograph.');
      return;
    }

    if (file.size > STUDENT_PHOTO_STANDARDS.maxBytes) {
      setErrorMsg('Photograph exceeds the 2 MB limit. Please choose a smaller file.');
      return;
    }

    setBusy(true);
    try {
      const objectUrl = URL.createObjectURL(file);
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Could not read image file.'));
        img.src = objectUrl;
      });

      if (
        img.naturalWidth < STUDENT_PHOTO_STANDARDS.minWidth ||
        img.naturalHeight < STUDENT_PHOTO_STANDARDS.minHeight
      ) {
        URL.revokeObjectURL(objectUrl);
        throw new Error(
          `Photograph resolution is too small (${img.naturalWidth}×${img.naturalHeight}px). Minimum required is ${STUDENT_PHOTO_STANDARDS.minWidth}×${STUDENT_PHOTO_STANDARDS.minHeight}px.`
        );
      }

      // Auto center-crop to official 5:6 passport portrait ratio (400×480 px)
      const targetW = STUDENT_PHOTO_STANDARDS.targetWidth;
      const targetH = STUDENT_PHOTO_STANDARDS.targetHeight;
      const targetRatio = targetW / targetH;
      const sourceRatio = img.naturalWidth / img.naturalHeight;

      let sx = 0;
      let sy = 0;
      let sw = img.naturalWidth;
      let sh = img.naturalHeight;

      if (sourceRatio > targetRatio) {
        sw = Math.round(img.naturalHeight * targetRatio);
        sx = Math.round((img.naturalWidth - sw) / 2);
      } else {
        sh = Math.round(img.naturalWidth / targetRatio);
        // Bias slightly toward upper third so heads/faces remain centered
        sy = Math.round((img.naturalHeight - sh) * 0.25);
      }

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(objectUrl);
        throw new Error('Image processor unavailable in this browser.');
      }

      ctx.fillStyle = '#F6F4EF';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
      URL.revokeObjectURL(objectUrl);

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Could not encode passport photo.'))),
          'image/jpeg',
          0.9
        );
      });

      const localDataUrl = canvas.toDataURL('image/jpeg', 0.85);
      setPreviewUrl(localDataUrl);

      const fd = new FormData();
      fd.append('kind', 'photo');
      if (studentId) fd.append('student_id', studentId);
      fd.append('file', new File([blob], 'passport.jpg', { type: 'image/jpeg' }));

      const res = await fetch('/api/portal/student/upload', {
        method: 'POST',
        body: fd,
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: { photo_path: string; photo_url: string };
        error?: { message: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        throw new Error(json.error?.message || 'Passport upload failed.');
      }

      setSuccessMsg('Standards verified (400×480 px). Updated across ID card, reports & portal.');
      onUploaded(json.data.photo_url || localDataUrl, json.data.photo_path);
    } catch (err) {
      setPreviewUrl(null);
      setErrorMsg(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  const displaySrc = previewUrl || currentPhotoUrl || null;
  const initials = studentName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('') || 'ST';

  return (
    <div className="flex flex-col sm:flex-row gap-4 items-start rounded-lg border border-[#DDD7CC] bg-[#F6F4EF]/70 p-4">
      <div className="shrink-0">
        {displaySrc ? (
          <img
            src={displaySrc}
            alt={`${studentName} passport`}
            className="h-28 w-24 object-cover border-2 border-[#C4A56A] bg-white"
          />
        ) : (
          <div className="h-28 w-24 grid place-items-center border-2 border-dashed border-[#C4A56A] bg-white font-serif text-2xl text-[#132238]/60">
            {initials}
          </div>
        )}
      </div>

      <div className="space-y-2 min-w-0 flex-1">
        <div>
          <strong className="text-sm text-[#132238] block">
            Official Passport Photograph
          </strong>
          <p className="text-[11px] text-[#4F5A69] leading-relaxed mt-0.5">
            Compliance standard: JPEG, PNG, or WebP &bull; Max 2 MB &bull; Min 200&times;240 px.
            Automatically formatted to official 400&times;480 (5:6) passport portrait and synced
            to ID card, termly report card, and portal.
          </p>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void processAndUpload(file);
          }}
        />

        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-2 bg-[#132238] px-3.5 py-2 text-[11px] uppercase tracking-[0.14em] font-semibold text-white hover:bg-[#1E3354] disabled:opacity-60 transition-colors cursor-pointer"
        >
          <Camera className="h-3.5 w-3.5" />
          <span>{busy ? 'Verifying & Uploading...' : displaySrc ? 'Replace Passport Photo' : 'Upload Passport Photo'}</span>
        </button>

        {successMsg && (
          <p className="flex items-start gap-1.5 text-xs text-emerald-800">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </p>
        )}
        {errorMsg && (
          <p className="flex items-start gap-1.5 text-xs text-red-700">
            <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </p>
        )}
      </div>
    </div>
  );
}
