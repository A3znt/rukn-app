import { useEffect, useRef, useState } from 'react';
import { Camera, Check, X } from 'lucide-react';

type Detector = { detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
type DetectorClass = new (options: { formats: string[] }) => Detector;

export function stickerCode(raw: string): string {
  const value = raw.trim();
  if (/^\d{6,12}$/.test(value)) return value;
  try {
    const payload = JSON.parse(value) as Record<string, unknown>;
    if (String(payload.client || '').toLowerCase() !== 'sabil' ||
        String(payload.type || '').toLowerCase() !== 'orders') return '';
    const code = String(payload.code || '');
    return /^\d{6,12}$/.test(code) ? code : '';
  } catch { return ''; }
}

export default function StickerLink({ current, busy, onLink }: {
  current: string; busy: boolean; onLink: (code: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [raw, setRaw] = useState('');
  const [cameraError, setCameraError] = useState('');
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const frameRef = useRef<number>(0);
  const scanningRef = useRef(false);
  const code = stickerCode(raw);

  useEffect(() => {
    if (!open) return;
    let active = true;
    async function start() {
      const DetectorApi = (window as Window & { BarcodeDetector?: DetectorClass }).BarcodeDetector;
      if (!DetectorApi || !navigator.mediaDevices?.getUserMedia) {
        setCameraError('الماسح غير متاح في هذا المتصفح. اكتب الرقم المطبوع على الملصق.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' } } });
        if (!active) { stream.getTracks().forEach((track) => track.stop()); return; }
        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();
        const detector = new DetectorApi({ formats: ['qr_code'] });
        async function scan() {
          if (!active || scanningRef.current || !video) return;
          scanningRef.current = true;
          try {
            const values = await detector.detect(video);
            for (const item of values) {
              const matched = stickerCode(item.rawValue);
              if (matched) {
                setRaw(matched);
                setCameraError('قُرئ الكود. راجع الرقم ثم اضغط ربط الملصق.');
                active = false;
                stream.getTracks().forEach((track) => track.stop());
                break;
              }
            }
          } catch { /* A frame may be unreadable; keep scanning. */ }
          scanningRef.current = false;
          if (active) frameRef.current = window.setTimeout(scan, 250);
        }
        void scan();
      } catch {
        setCameraError('تعذر فتح الكاميرا. اسمح لها من إعدادات المتصفح أو اكتب الرقم المطبوع.');
      }
    }
    void start();
    return () => {
      active = false;
      window.clearTimeout(frameRef.current);
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      if (videoRef.current) videoRef.current.srcObject = null;
    };
  }, [open]);

  return <div className="sticker-link">
    <button type="button" className="btn ghost full" disabled={busy} onClick={() => setOpen(!open)}><Camera size={17} /> {open ? 'إغلاق ماسح الملصق' : 'ربط ملصق درب السبيل'}</button>
    {open && <div className="sticker-link-panel">
      <p>امسح QR الموجود على ملصق درب السبيل، أو اكتب رقمه. الربط يغيّر رقم الشحنة في درب السبيل وركن.</p>
      <video ref={videoRef} className="sticker-link-video" playsInline muted aria-label="معاينة كاميرا الملصق" />
      {cameraError && <small role="status">{cameraError}</small>}
      <label className="field">رقم الملصق<input inputMode="numeric" autoComplete="off" value={raw} onChange={(event) => setRaw(event.target.value)} placeholder="مثال: 5144301" dir="ltr" /></label>
      {raw && !code && <small className="field-hint-error">الرمز غير معروف. استخدم QR درب السبيل أو الرقم المطبوع عليه.</small>}
      <div className="sticker-link-actions"><button type="button" className="btn primary" disabled={busy || !code || code === current} onClick={() => { if (window.confirm(`ربط الملصق ${code} بهذه الطلبية في درب السبيل؟`)) onLink(code); }}><Check size={16} /> ربط الملصق</button><button type="button" className="btn ghost" onClick={() => setOpen(false)}><X size={16} /> إلغاء</button></div>
    </div>}
  </div>;
}
