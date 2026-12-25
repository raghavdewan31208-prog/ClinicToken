import { WifiOff } from 'lucide-react';
import type { AppMode, Language } from '../types';
import { getPatientCopy } from '../lib/i18n';

interface OfflineBannerProps {
  isOnline: boolean;
  mode: AppMode;
  lang: Language;
}

export function OfflineBanner({ isOnline, mode, lang }: OfflineBannerProps) {
  if (isOnline) return null;

  const copy = getPatientCopy(lang);
  const message = mode === 'demo' ? copy.offlineDemoBanner : copy.offlineLiveBanner;

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print border-b border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-medium text-amber-950"
    >
      <div className="mx-auto flex max-w-5xl items-center gap-2">
        <WifiOff className="h-4 w-4 shrink-0 text-amber-800" aria-hidden="true" />
        <span>{message}</span>
      </div>
    </div>
  );
}
