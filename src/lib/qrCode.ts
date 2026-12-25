import QRCode from 'qrcode';

export interface QrMatrixData {
  size: number;
  modules: number[];
}

export function resolveBookingQrUrl(configuredPublicUrl: string, fallbackOrigin: string): string {
  const trimmed = configuredPublicUrl.trim();
  const base = trimmed || fallbackOrigin.trim() || 'https://nowait-clinic.app';
  return base.endsWith('/') ? base : `${base}/`;
}

export function isLocalhostUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '0.0.0.0'
    );
  } catch {
    return url.includes('localhost') || url.includes('127.0.0.1');
  }
}

export function createQrMatrixData(value: string): QrMatrixData {
  const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
  return {
    size: qr.modules.size,
    modules: Array.from(qr.modules.data),
  };
}

export async function generateBookingQrSvg(url: string): Promise<string> {
  return QRCode.toString(url, {
    type: 'svg',
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0F172A',
      light: '#FFFFFF',
    },
  });
}
