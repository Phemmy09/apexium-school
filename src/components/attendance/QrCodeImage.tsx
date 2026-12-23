'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

/**
 * Renders a real, camera-scannable QR code data URL directly in the browser.
 */
export function QrCodeImage({
  value,
  size = 180,
  className = '',
  alt = 'QR Code',
}: {
  value: string;
  size?: number;
  className?: string;
  alt?: string;
}) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    if (!value) return;
    QRCode.toDataURL(value, { width: size, margin: 1, errorCorrectionLevel: 'M' })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        className={`bg-slate-100 animate-pulse rounded ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }

  return <img src={dataUrl} alt={alt} width={size} height={size} className={className} />;
}
