import { normalizeIndianMobile } from './queueLogic';

function normalizeWhatsAppTarget(phone?: string | null): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10 && /^[6-9]/.test(digits)) return `91${digits}`;
  if (digits.length >= 11 && digits.length <= 15) return digits;
  return '';
}

/**
 * Reception -> Patient one-tap WhatsApp update link.
 * Returns null if the patient (e.g. a walk-in) has no valid mobile number.
 */
export function buildPatientUpdateWhatsAppUrl(params: {
  mobile: string | null;
  clinicName: string;
  tokenNumber: number;
  patientsAhead: number | null;
  waitRangeText: string;
}): string | null {
  if (!params.mobile) return null;
  const normalized = normalizeIndianMobile(params.mobile);
  if (!normalized) return null;

  const aheadText =
    params.patientsAhead === 0
      ? 'You are next in line'
      : params.patientsAhead !== null
        ? `${params.patientsAhead} patients ahead`
        : 'please check with reception';

  const message =
    `Hello from ${params.clinicName}. Your Token #${params.tokenNumber} update: ` +
    `${aheadText}, estimated wait ${params.waitRangeText}. ` +
    `Please reach 10 minutes before your turn.`;

  return `https://wa.me/91${normalized}?text=${encodeURIComponent(message)}`;
}

/**
 * Patient -> Clinic one-tap WhatsApp message link with token number and status.
 * Requires a configured clinic WhatsApp number; returns null when not configured.
 */
export function buildClinicWhatsAppUrl(params: {
  clinicPhone?: string | null;
  clinicName: string;
  tokenNumber: number;
  statusLabel: string;
}): string | null {
  const target = normalizeWhatsAppTarget(params.clinicPhone);
  if (!target) return null;
  const message = `Hello ${params.clinicName}, I am checking on Token #${params.tokenNumber} (current status: ${params.statusLabel}).`;
  return `https://wa.me/${target}?text=${encodeURIComponent(message)}`;
}

/**
 * Patient -> Reception one-tap WhatsApp message link when a token was skipped.
 * Requires a configured clinic WhatsApp number; returns null when not configured.
 */
export function buildRequeueRequestWhatsAppUrl(params: {
  clinicPhone?: string | null;
  clinicName: string;
  tokenNumber: number;
}): string | null {
  const target = normalizeWhatsAppTarget(params.clinicPhone);
  if (!target) return null;
  const message = `Hello ${params.clinicName}, my Token #${params.tokenNumber} was skipped. Please re-queue me if possible.`;
  return `https://wa.me/${target}?text=${encodeURIComponent(message)}`;
}
