import { useRef, useState, type FormEvent } from 'react';
import { UserPlus, Zap } from 'lucide-react';
import { validateBookingInput } from '../lib/queueLogic';
import type { VisitType } from '../types';

interface WalkInFormProps {
  disabled: boolean;
  onAddWalkIn: (input: {
    patientName: string;
    mobile: string | null;
    visitType: VisitType;
    isPriority: boolean;
    whatsappOptIn?: boolean;
  }) => Promise<{ ok: boolean; status?: 'created' | 'duplicate'; error?: string }>;
}

const VISIT_OPTIONS: { value: VisitType; label: string }[] = [
  { value: 'first_visit', label: 'First Visit' },
  { value: 'follow_up', label: 'Follow-up' },
  { value: 'report_review', label: 'Report Review' },
  { value: 'other', label: 'Other' },
];

export function WalkInForm({ disabled, onAddWalkIn }: WalkInFormProps) {
  const [patientName, setPatientName] = useState('');
  const [mobile, setMobile] = useState('');
  const [visitType, setVisitType] = useState<VisitType>('first_visit');
  const [isPriority, setIsPriority] = useState(false);
  const [whatsappOptIn, setWhatsappOptIn] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    patientName?: string;
    mobile?: string;
  }>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submitLock = useRef(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitLock.current) return;

    setErrorMsg(null);
    const validation = validateBookingInput({
      patientName,
      mobile,
      visitType,
      mobileRequired: false,
    });

    if (!validation.valid) {
      const nextErrors: { patientName?: string; mobile?: string } = {};
      if (validation.errors.patientName) {
        nextErrors.patientName = 'Enter patient name (2–60 characters).';
      }
      if (validation.errors.mobile) {
        nextErrors.mobile = 'Mobile must be 10 digits starting with 6–9, or leave blank.';
      }
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    submitLock.current = true;
    setSubmitting(true);
    try {
      const res = await onAddWalkIn({
        patientName: validation.normalized.patientName,
        mobile: validation.normalized.mobile,
        visitType: validation.normalized.visitType,
        isPriority,
        whatsappOptIn: Boolean(validation.normalized.mobile) && whatsappOptIn,
      });

      if (res.ok && res.status === 'created') {
        setPatientName('');
        setMobile('');
        setVisitType('first_visit');
        setIsPriority(false);
        setWhatsappOptIn(false);
      } else if (!res.ok && res.error) {
        setErrorMsg(res.error);
      }
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      noValidate
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
    >
      <div className="flex items-center gap-2">
        <UserPlus className="h-5 w-5 text-teal-700" aria-hidden="true" />
        <h2 className="text-base font-bold text-slate-900">Add Walk-in Patient</h2>
      </div>

      {errorMsg && (
        <p
          role="alert"
          className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
        >
          {errorMsg}
        </p>
      )}

      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label htmlFor="walkin-name" className="block text-xs font-semibold text-slate-700">
            Patient Name *
          </label>
          <input
            id="walkin-name"
            type="text"
            maxLength={60}
            disabled={disabled || submitting}
            value={patientName}
            onChange={(e) => {
              setPatientName(e.target.value);
              if (fieldErrors.patientName) {
                setFieldErrors((prev) => ({ ...prev, patientName: undefined }));
              }
            }}
            placeholder="Full name"
            aria-invalid={Boolean(fieldErrors.patientName)}
            aria-describedby={fieldErrors.patientName ? 'walkin-name-error' : undefined}
            className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
          />
          {fieldErrors.patientName && (
            <p id="walkin-name-error" className="mt-1 text-xs font-medium text-red-700">
              {fieldErrors.patientName}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="walkin-mobile" className="block text-xs font-semibold text-slate-700">
            Mobile (optional)
          </label>
          <input
            id="walkin-mobile"
            type="tel"
            inputMode="numeric"
            disabled={disabled || submitting}
            value={mobile}
            onChange={(e) => {
              setMobile(e.target.value);
              if (fieldErrors.mobile) {
                setFieldErrors((prev) => ({ ...prev, mobile: undefined }));
              }
            }}
            placeholder="10-digit mobile"
            aria-invalid={Boolean(fieldErrors.mobile)}
            aria-describedby={fieldErrors.mobile ? 'walkin-mobile-error' : undefined}
            className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
          />
          {fieldErrors.mobile && (
            <p id="walkin-mobile-error" className="mt-1 text-xs font-medium text-red-700">
              {fieldErrors.mobile}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="walkin-visit" className="block text-xs font-semibold text-slate-700">
            Visit Type
          </label>
          <select
            id="walkin-visit"
            disabled={disabled || submitting}
            value={visitType}
            onChange={(e) => setVisitType(e.target.value as VisitType)}
            className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
          >
            {VISIT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col justify-between gap-2">
          <label className="mt-1 flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-1.5 text-xs font-semibold text-amber-950">
            <input
              type="checkbox"
              disabled={disabled || submitting}
              checked={isPriority}
              onChange={(e) => setIsPriority(e.target.checked)}
              className="h-4 w-4 accent-amber-700"
            />
            <Zap className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
            <span>Emergency Priority</span>
          </label>

          <button
            type="submit"
            disabled={disabled || submitting}
            className="min-h-[44px] rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
          >
            {submitting ? 'Adding...' : 'Add Walk-in'}
          </button>
        </div>
      </div>

      <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700">
        <input
          type="checkbox"
          disabled={disabled || submitting}
          checked={whatsappOptIn}
          onChange={(e) => setWhatsappOptIn(e.target.checked)}
          className="h-4 w-4 accent-teal-700"
        />
        <span>Patient opted in for WhatsApp turn updates (when mobile entered)</span>
      </label>
    </form>
  );
}
