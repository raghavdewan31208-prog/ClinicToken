import { describe, expect, it } from 'vitest';
import {
  buildClinicWhatsAppUrl,
  buildPatientUpdateWhatsAppUrl,
  buildRequeueRequestWhatsAppUrl,
} from './whatsapp';

describe('whatsapp link builders', () => {
  it('builds reception update link with 91 prefix and encoded queue summary', () => {
    const url = buildPatientUpdateWhatsAppUrl({
      mobile: '9876543210',
      clinicName: 'Sunrise Family Clinic',
      tokenNumber: 5,
      patientsAhead: 2,
      waitRangeText: '13–21 min',
    });

    expect(url).not.toBeNull();
    expect(url!.startsWith('https://wa.me/919876543210?text=')).toBe(true);
    const decoded = decodeURIComponent(url!.split('text=')[1]);
    expect(decoded).toContain('Token #5');
    expect(decoded).toContain('Sunrise Family Clinic');
    expect(decoded).toContain('2 patients ahead');
    expect(decoded).toContain('13–21 min');
  });

  it('returns null for missing mobile on reception update link', () => {
    expect(
      buildPatientUpdateWhatsAppUrl({
        mobile: null,
        clinicName: 'Sunrise Family Clinic',
        tokenNumber: 5,
        patientsAhead: 0,
        waitRangeText: "You're next",
      })
    ).toBeNull();
  });

  it('requires a configured clinic number for patient-to-clinic WhatsApp links', () => {
    expect(
      buildClinicWhatsAppUrl({
        clinicPhone: '',
        clinicName: 'Sunrise Family Clinic',
        tokenNumber: 9,
        statusLabel: 'Waiting',
      })
    ).toBeNull();

    const url = buildClinicWhatsAppUrl({
      clinicPhone: '9876543210',
      clinicName: 'Sunrise Family Clinic',
      tokenNumber: 9,
      statusLabel: 'Waiting',
    });
    expect(url).not.toBeNull();
    expect(url!.startsWith('https://wa.me/919876543210?text=')).toBe(true);
    const decoded = decodeURIComponent(url!.split('text=')[1]);
    expect(decoded).toContain('#9');
    expect(decoded).toContain('Waiting');

    expect(
      buildRequeueRequestWhatsAppUrl({
        clinicPhone: '',
        clinicName: 'Sunrise Family Clinic',
        tokenNumber: 4,
      })
    ).toBeNull();

    const requeueUrl = buildRequeueRequestWhatsAppUrl({
      clinicPhone: '919000000000',
      clinicName: 'Sunrise Family Clinic',
      tokenNumber: 4,
    });
    expect(requeueUrl!.startsWith('https://wa.me/919000000000?text=')).toBe(true);
    expect(decodeURIComponent(requeueUrl!.split('text=')[1])).toContain('#4');
  });
});
