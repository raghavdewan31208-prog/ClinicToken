import { describe, expect, it } from 'vitest';
import {
  createQrMatrixData,
  generateBookingQrSvg,
  isLocalhostUrl,
  resolveBookingQrUrl,
} from './qrCode';

describe('qrCode helper', () => {
  it('encodes the exact booking URL into a valid QR matrix and SVG', async () => {
    const targetUrl = 'https://nowait-clinic.example.com/';
    const matrix = createQrMatrixData(targetUrl);
    expect(matrix.size).toBeGreaterThanOrEqual(21);
    expect(matrix.modules.length).toBe(matrix.size * matrix.size);

    const svg = await generateBookingQrSvg(targetUrl);
    expect(svg).toContain('<svg');
    expect(svg).toContain('viewBox=');
  });

  it('prefers configured production URL over localhost origin and detects localhost warnings', () => {
    expect(resolveBookingQrUrl('https://clinic.example.com', 'http://localhost:5173')).toBe(
      'https://clinic.example.com/'
    );
    expect(resolveBookingQrUrl('', 'http://127.0.0.1:4173')).toBe('http://127.0.0.1:4173/');
    expect(isLocalhostUrl('http://localhost:5173/')).toBe(true);
    expect(isLocalhostUrl('http://127.0.0.1:4173/')).toBe(true);
    expect(isLocalhostUrl('https://clinic.example.com/')).toBe(false);
  });
});
