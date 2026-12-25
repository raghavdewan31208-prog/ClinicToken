import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type {
  AppMode,
  Clinic,
  ClinicSettings,
  DemoState,
  Language,
  PublicClinicSummary,
  QueueEntry,
  SessionOverride,
  StaffProfile,
  TrackingView,
  UndoSnapshot,
  VisitType,
} from '../types';
import {
  bookTokenInState,
  buildPublicClinicSummary,
  buildTrackingView,
  callNextInState,
  getTodayEntries,
  recordMobileRevealInState,
  transitionEntryInState,
  undoActionInState,
  updateClinicProfileInState,
  updateSettingsInState,
  type EntryAction,
} from '../lib/queueLogic';
import { getKolkataDateString } from '../lib/timeUtils';
import { getSavedLanguage, saveLanguage } from '../lib/i18n';
import {
  loadDemoState,
  resetDemoState,
  saveDemoState,
  subscribeDemoSync,
} from '../lib/demoStore';
import {
  callNextRpc,
  createTokenRpc,
  emitPublicQueuePing,
  fetchPublicClinicSummaryRpc,
  fetchStaffQueueState,
  fetchTrackingViewRpc,
  getAuthSessionAndProfile,
  getConfiguredClinicId,
  isSupabaseConfigured,
  logMobileRevealRpc,
  mapSupabaseError,
  signInStaffWithPassword,
  signOutStaffSession,
  subscribePublicQueuePing,
  subscribeStaffAuthChanges,
  subscribeStaffRealtime,
  undoQueueActionRpc,
  updateClinicProfileRpc,
  updateClinicSettingsRpc,
  updateEntryStatusRpc,
} from '../lib/supabaseClient';
import type { ToastItem } from '../components/ToastContainer';

export interface QueueContextValue {
  mode: AppMode;
  clinicId: string;
  lang: Language;
  setLang: (lang: Language) => void;
  isOnline: boolean;
  loading: boolean;
  error: string | null;
  lastUpdatedAt: string;
  realtimeStatus: 'connected' | 'reconnecting' | 'stale';
  sessionExpired: boolean;
  retryLoad: () => Promise<void>;
  refreshPublicSummary: () => Promise<boolean>;
  clinic: Clinic | null;
  settings: ClinicSettings | null;
  publicSummary: PublicClinicSummary | null;
  todayEntries: QueueEntry[];
  staffUser: { id: string; email: string | null } | null;
  staffProfile: StaffProfile | null;
  authLoading: boolean;
  signInStaff: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  signOutStaff: () => Promise<void>;
  bookOnlineToken: (input: {
    patientName: string;
    mobile: string;
    visitType: VisitType;
    whatsappOptIn?: boolean;
  }) => Promise<
    | { ok: true; status: 'created' | 'duplicate'; entryId: string; tokenNumber: number }
    | { ok: false; error: string }
  >;
  addWalkInToken: (input: {
    patientName: string;
    mobile: string | null;
    visitType: VisitType;
    isPriority: boolean;
    whatsappOptIn?: boolean;
  }) => Promise<
    | { ok: true; status: 'created' | 'duplicate'; entryId: string; tokenNumber: number }
    | { ok: false; error: string }
  >;
  fetchTracking: (trackingId: string) => Promise<TrackingView | null>;
  subscribeTrackingUpdates: (
    callback: () => void,
    onStatusChange?: (status: 'connected' | 'reconnecting' | 'stale') => void
  ) => () => void;
  cancelMyToken: (trackingId: string) => Promise<{ ok: boolean; error?: string }>;
  callNext: () => Promise<{ ok: boolean; error?: string }>;
  performEntryAction: (
    entryId: string,
    action: Exclude<EntryAction, 'cancel'>
  ) => Promise<{ ok: boolean; error?: string }>;
  revealMobileWithAudit: (
    entryId: string
  ) => Promise<{ ok: boolean; mobile?: string | null; error?: string }>;
  updateSettings: (patch: {
    bookings_open?: boolean;
    queue_paused?: boolean;
    session_override?: SessionOverride;
    break_duration_minutes?: number | null;
    delay_notice?: string;
    avg_consult_minutes?: number;
  }) => Promise<{ ok: boolean; error?: string }>;
  updateClinicProfile: (
    patch: Partial<
      Pick<
        Clinic,
        | 'full_address'
        | 'maps_url'
        | 'clinic_phone'
        | 'clinic_whatsapp'
        | 'doctor_credentials'
        | 'consultation_fee_note'
        | 'emergency_disclaimer'
      >
    >
  ) => Promise<{ ok: boolean; error?: string }>;
  resetDemo: () => void;
  toasts: ToastItem[];
  dismissToast: (id: string) => void;
  notify: (message: string, variant?: ToastItem['variant']) => void;
}

const QueueContext = createContext<QueueContextValue | null>(null);

const UNDO_TOAST_MS = 12_000;
const STANDARD_TOAST_MS = 4_500;

export function QueueProvider({ children }: { children: ReactNode }) {
  const mode: AppMode = isSupabaseConfigured() ? 'supabase' : 'demo';
  const clinicId = getConfiguredClinicId();

  const [lang, setLangState] = useState<Language>(() => getSavedLanguage());
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const [demoState, setDemoState] = useState<DemoState>(() =>
    mode === 'demo'
      ? loadDemoState()
      : {
          version: 1,
          clinic: {
            id: clinicId,
            name: '',
            doctor_name: '',
            speciality: '',
            area: '',
            timings: '',
            full_address: '',
            maps_url: '',
            clinic_phone: '',
            clinic_whatsapp: '',
            doctor_credentials: '',
            consultation_fee_note: '',
            emergency_disclaimer: '',
            created_at: '',
          },
          settings: {
            clinic_id: clinicId,
            bookings_open: true,
            queue_paused: false,
            session_override: 'auto',
            break_duration_minutes: null,
            delay_notice: '',
            avg_consult_minutes: 8,
            updated_at: '',
            updated_by: null,
          },
          entries: [],
          events: [],
          daily_counters: {},
        }
  );

  const [liveSummary, setLiveSummary] = useState<PublicClinicSummary | null>(null);
  const [liveStaffEntries, setLiveStaffEntries] = useState<QueueEntry[]>([]);
  const [liveStaffSettings, setLiveStaffSettings] = useState<ClinicSettings | null>(null);
  const [liveStaffClinic, setLiveStaffClinic] = useState<Clinic | null>(null);
  const [loading, setLoading] = useState<boolean>(mode === 'supabase');
  const [error, setError] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string>(() => new Date().toISOString());
  const [realtimeStatus, setRealtimeStatus] = useState<'connected' | 'reconnecting' | 'stale'>('connected');
  const [sessionExpired, setSessionExpired] = useState(false);

  const [staffUser, setStaffUser] = useState<{ id: string; email: string | null } | null>(null);
  const [staffProfile, setStaffProfile] = useState<StaffProfile | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(mode === 'supabase');

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastTimers = useRef<Map<string, number>>(new Map());

  const setLang = useCallback((nextLang: Language) => {
    setLangState(nextLang);
    saveLanguage(nextLang);
  }, []);

  const dismissToast = useCallback((id: string) => {
    const timer = toastTimers.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      toastTimers.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (item: Omit<ToastItem, 'id'>, durationMs = STANDARD_TOAST_MS) => {
      const id =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random()}`;
      setToasts((prev) => [...prev.slice(-3), { ...item, id }]);
      const timer = window.setTimeout(() => {
        dismissToast(id);
      }, durationMs);
      toastTimers.current.set(id, timer);
      return id;
    },
    [dismissToast]
  );

  const notify = useCallback(
    (message: string, variant: ToastItem['variant'] = 'info') => {
      pushToast({ message, variant }, STANDARD_TOAST_MS);
    },
    [pushToast]
  );

  // Track browser online/offline transitions
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Cleanup toast timers on unmount
  useEffect(() => {
    const timers = toastTimers.current;
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
    };
  }, []);

  // Demo Mode: sync across browser tabs via BroadcastChannel + storage event
  useEffect(() => {
    if (mode !== 'demo') return;
    return subscribeDemoSync((next) => {
      setDemoState(next);
      setLastUpdatedAt(new Date().toISOString());
    });
  }, [mode]);

  const loadSupabasePublic = useCallback(async (silent = false): Promise<boolean> => {
    if (mode !== 'supabase') return true;
    if (!silent) setLoading(true);
    setError(null);
    try {
      const summary = await fetchPublicClinicSummaryRpc(clinicId);
      setLiveSummary(summary);
      setLastUpdatedAt(new Date().toISOString());
      setRealtimeStatus('connected');
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Supabase.');
      setRealtimeStatus('stale');
      return false;
    } finally {
      if (!silent) setLoading(false);
    }
  }, [mode, clinicId]);

  const loadSupabaseAuthAndStaff = useCallback(async () => {
    if (mode !== 'supabase') return;
    setAuthLoading(true);
    try {
      const { user, profile } = await getAuthSessionAndProfile(clinicId);
      setStaffUser(user);
      setStaffProfile(profile);
      if (user && profile) {
        const staffData = await fetchStaffQueueState(clinicId);
        setLiveStaffClinic(staffData.clinic);
        setLiveStaffSettings(staffData.settings);
        setLiveStaffEntries(staffData.entries);
      } else {
        setLiveStaffEntries([]);
      }
    } catch (err) {
      console.error('[NoWait Auth/Staff Error]', err);
    } finally {
      setAuthLoading(false);
    }
  }, [mode, clinicId]);

  // Initial load & Realtime subscriptions in Supabase Mode
  useEffect(() => {
    if (mode !== 'supabase') return;
    void loadSupabasePublic();
    void loadSupabaseAuthAndStaff();

    const unsubAuth = subscribeStaffAuthChanges((event, hasSession) => {
      if (!hasSession && (event === 'SIGNED_OUT' || event === 'TOKEN_REFRESHED')) {
        setSessionExpired(event !== 'SIGNED_OUT');
      } else if (hasSession) {
        setSessionExpired(false);
      }
      void loadSupabaseAuthAndStaff();
    });
    const unsubPing = subscribePublicQueuePing(
      clinicId,
      () => {
        void loadSupabasePublic(true);
      },
      (status) => {
        setRealtimeStatus(status);
      }
    );
    const poll = window.setInterval(() => {
      void loadSupabasePublic(true);
    }, 10_000);

    return () => {
      unsubAuth();
      unsubPing();
      window.clearInterval(poll);
    };
  }, [mode, clinicId, loadSupabasePublic, loadSupabaseAuthAndStaff]);

  useEffect(() => {
    if (mode !== 'supabase' || !staffProfile) return;
    return subscribeStaffRealtime(clinicId, () => {
      void loadSupabaseAuthAndStaff();
      void loadSupabasePublic(true);
    });
  }, [mode, clinicId, staffProfile, loadSupabaseAuthAndStaff, loadSupabasePublic]);

  const retryLoad = useCallback(async () => {
    if (mode === 'demo') {
      setDemoState(loadDemoState());
      setLastUpdatedAt(new Date().toISOString());
      return;
    }
    await Promise.all([loadSupabasePublic(), loadSupabaseAuthAndStaff()]);
  }, [mode, loadSupabasePublic, loadSupabaseAuthAndStaff]);

  const refreshPublicSummary = useCallback(async (): Promise<boolean> => {
    if (mode === 'demo') {
      setDemoState(loadDemoState());
      setLastUpdatedAt(new Date().toISOString());
      return true;
    }
    return loadSupabasePublic(true);
  }, [mode, loadSupabasePublic]);

  const commitDemo = useCallback((next: DemoState) => {
    saveDemoState(next, true);
    setDemoState(next);
    setLastUpdatedAt(new Date().toISOString());
  }, []);

  const broadcastLivePing = useCallback(async () => {
    if (mode !== 'supabase') return;
    try {
      const summary = await fetchPublicClinicSummaryRpc(clinicId);
      setLiveSummary(summary);
      await emitPublicQueuePing(clinicId, summary.current_token, summary.waiting_count);
    } catch {
      // Ignore secondary refresh/ping failures after primary RPC succeeded
    }
  }, [mode, clinicId]);

  const signInStaff = useCallback(
    async (email: string, password: string) => {
      if (mode !== 'supabase') {
        return { ok: true };
      }
      try {
        const res = await signInStaffWithPassword(email, password, clinicId);
        setStaffUser(res.user);
        setStaffProfile(res.profile);
        if (!res.profile) {
          return {
            ok: false,
            error: 'Signed in, but no clinic staff profile is linked to this account.',
          };
        }
        await loadSupabaseAuthAndStaff();
        return { ok: true };
      } catch (err) {
        return { ok: false, error: mapSupabaseError(err, 'Sign in failed.') };
      }
    },
    [mode, clinicId, loadSupabaseAuthAndStaff]
  );

  const signOutStaff = useCallback(async () => {
    if (mode !== 'supabase') return;
    try {
      await signOutStaffSession();
      setStaffUser(null);
      setStaffProfile(null);
      setLiveStaffEntries([]);
      notify('Signed out.', 'info');
    } catch (err) {
      notify(mapSupabaseError(err, 'Could not sign out.'), 'error');
    }
  }, [mode, notify]);

  const requireOnlineInLive = useCallback((): string | null => {
    if (mode === 'supabase' && !isOnline) {
      return 'You are offline. Reconnect to internet to update the live queue.';
    }
    return null;
  }, [mode, isOnline]);

  const bookOnlineToken = useCallback(
    async (input: {
      patientName: string;
      mobile: string;
      visitType: VisitType;
      whatsappOptIn?: boolean;
    }) => {
      const offlineErr = requireOnlineInLive();
      if (offlineErr) {
        notify(offlineErr, 'error');
        return { ok: false as const, error: offlineErr };
      }

      if (mode === 'demo') {
        const latest = loadDemoState();
        const res = bookTokenInState(latest, {
          patientName: input.patientName,
          mobile: input.mobile,
          visitType: input.visitType,
          source: 'online',
          whatsappOptIn: input.whatsappOptIn,
        });
        if (!res.ok) {
          notify(res.message, 'error');
          return { ok: false as const, error: res.message };
        }
        if (res.status === 'created') {
          commitDemo(res.state);
          notify(`Token #${res.entry.token_number} booked!`, 'success');
        }
        return {
          ok: true as const,
          status: res.status,
          entryId: res.entry.id,
          tokenNumber: res.entry.token_number,
        };
      }

      try {
        const res = await createTokenRpc({
          clinicId,
          patientName: input.patientName,
          mobile: input.mobile,
          visitType: input.visitType,
          source: 'online',
          whatsappOptIn: input.whatsappOptIn,
        });
        await broadcastLivePing();
        if (res.status === 'created') {
          notify(`Token #${res.token_number} booked!`, 'success');
        }
        return {
          ok: true as const,
          status: res.status,
          entryId: res.entry_id,
          tokenNumber: res.token_number,
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not book token.';
        notify(msg, 'error');
        return { ok: false as const, error: msg };
      }
    },
    [mode, clinicId, requireOnlineInLive, commitDemo, broadcastLivePing, notify]
  );

  const addWalkInToken = useCallback(
    async (input: {
      patientName: string;
      mobile: string | null;
      visitType: VisitType;
      isPriority: boolean;
      whatsappOptIn?: boolean;
    }) => {
      const offlineErr = requireOnlineInLive();
      if (offlineErr) {
        notify(offlineErr, 'error');
        return { ok: false as const, error: offlineErr };
      }

      if (mode === 'demo') {
        const latest = loadDemoState();
        const res = bookTokenInState(latest, {
          patientName: input.patientName,
          mobile: input.mobile,
          visitType: input.visitType,
          source: 'walk_in',
          isPriority: input.isPriority,
          whatsappOptIn: input.whatsappOptIn,
          actor: 'reception',
        });
        if (!res.ok) {
          notify(res.message, 'error');
          return { ok: false as const, error: res.message };
        }
        if (res.status === 'duplicate') {
          const msg = `Duplicate mobile: Token #${res.entry.token_number} is already active today.`;
          notify(msg, 'error');
          return {
            ok: true as const,
            status: 'duplicate' as const,
            entryId: res.entry.id,
            tokenNumber: res.entry.token_number,
          };
        }
        commitDemo(res.state);
        notify(`Walk-in Token #${res.entry.token_number} added.`, 'success');
        return {
          ok: true as const,
          status: 'created' as const,
          entryId: res.entry.id,
          tokenNumber: res.entry.token_number,
        };
      }

      try {
        const res = await createTokenRpc({
          clinicId,
          patientName: input.patientName,
          mobile: input.mobile,
          visitType: input.visitType,
          source: 'walk_in',
          isPriority: input.isPriority,
          whatsappOptIn: input.whatsappOptIn,
        });
        await Promise.all([loadSupabaseAuthAndStaff(), broadcastLivePing()]);
        if (res.status === 'duplicate') {
          notify(`Duplicate mobile: Token #${res.token_number} is already active today.`, 'error');
        } else {
          notify(`Walk-in Token #${res.token_number} added.`, 'success');
        }
        return {
          ok: true as const,
          status: res.status,
          entryId: res.entry_id,
          tokenNumber: res.token_number,
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not add walk-in.';
        notify(msg, 'error');
        return { ok: false as const, error: msg };
      }
    },
    [mode, clinicId, requireOnlineInLive, commitDemo, loadSupabaseAuthAndStaff, broadcastLivePing, notify]
  );

  const fetchTracking = useCallback(
    async (trackingId: string): Promise<TrackingView | null> => {
      if (mode === 'demo') {
        const latest = loadDemoState();
        return buildTrackingView(latest.clinic, latest.settings, latest.entries, trackingId);
      }
      return fetchTrackingViewRpc(trackingId);
    },
    [mode]
  );

  const subscribeTrackingUpdates = useCallback(
    (
      callback: () => void,
      onStatusChange?: (status: 'connected' | 'reconnecting' | 'stale') => void
    ) => {
      if (mode === 'demo') {
        onStatusChange?.('connected');
        return subscribeDemoSync(() => callback());
      }
      const unsub = subscribePublicQueuePing(clinicId, callback, onStatusChange);
      const timer = window.setInterval(callback, 10_000);
      return () => {
        unsub();
        window.clearInterval(timer);
      };
    },
    [mode, clinicId]
  );

  const cancelMyToken = useCallback(
    async (trackingId: string) => {
      const offlineErr = requireOnlineInLive();
      if (offlineErr) {
        notify(offlineErr, 'error');
        return { ok: false, error: offlineErr };
      }

      if (mode === 'demo') {
        const latest = loadDemoState();
        const res = transitionEntryInState(latest, {
          entryId: trackingId,
          action: 'cancel',
          actor: 'patient',
        });
        if (!res.ok) {
          notify(res.message, 'error');
          return { ok: false, error: res.message };
        }
        commitDemo(res.state);
        notify(`Token #${res.entry.token_number} cancelled.`, 'info');
        return { ok: true };
      }

      try {
        await updateEntryStatusRpc(trackingId, 'cancel');
        await broadcastLivePing();
        notify('Token cancelled.', 'info');
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not cancel token.';
        notify(msg, 'error');
        return { ok: false, error: msg };
      }
    },
    [mode, requireOnlineInLive, commitDemo, broadcastLivePing, notify]
  );

  const executeUndo = useCallback(
    async (snapshot: UndoSnapshot, toastId: string) => {
      dismissToast(toastId);
      if (mode === 'demo') {
        const latest = loadDemoState();
        const undone = undoActionInState(latest, snapshot, { actor: 'reception' });
        if (!undone.ok) {
          notify(undone.message, 'error');
          return;
        }
        commitDemo(undone.state);
        notify(`Undid: ${snapshot.action_label}`, 'info');
        return;
      }

      try {
        await undoQueueActionRpc(clinicId, snapshot);
        await Promise.all([loadSupabaseAuthAndStaff(), broadcastLivePing()]);
        notify(`Undid: ${snapshot.action_label}`, 'info');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Undo failed.', 'error');
      }
    },
    [mode, clinicId, dismissToast, commitDemo, loadSupabaseAuthAndStaff, broadcastLivePing, notify]
  );

  const pushUndoToast = useCallback(
    (message: string, snapshot: UndoSnapshot) => {
      let createdToastId = '';
      createdToastId = pushToast(
        {
          message,
          variant: 'success',
          undoLabel: 'Undo',
          onUndo: () => {
            void executeUndo(snapshot, createdToastId);
          },
        },
        UNDO_TOAST_MS
      );
    },
    [pushToast, executeUndo]
  );

  const callNext = useCallback(async () => {
    const offlineErr = requireOnlineInLive();
    if (offlineErr) {
      notify(offlineErr, 'error');
      return { ok: false, error: offlineErr };
    }

    if (mode === 'demo') {
      const latest = loadDemoState();
      const res = callNextInState(latest, { actor: 'reception' });
      if (!res.ok) {
        notify(res.message, 'error');
        return { ok: false, error: res.message };
      }
      commitDemo(res.state);
      pushUndoToast(res.snapshot.action_label, res.snapshot);
      return { ok: true };
    }

    try {
      const snapshot = await callNextRpc(clinicId);
      await Promise.all([loadSupabaseAuthAndStaff(), broadcastLivePing()]);
      pushUndoToast('Updated consultation turn.', snapshot);
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not call next patient.';
      notify(msg, 'error');
      return { ok: false, error: msg };
    }
  }, [
    mode,
    clinicId,
    requireOnlineInLive,
    commitDemo,
    pushUndoToast,
    loadSupabaseAuthAndStaff,
    broadcastLivePing,
    notify,
  ]);

  const performEntryAction = useCallback(
    async (entryId: string, action: Exclude<EntryAction, 'cancel'>) => {
      const offlineErr = requireOnlineInLive();
      if (offlineErr) {
        notify(offlineErr, 'error');
        return { ok: false, error: offlineErr };
      }

      if (mode === 'demo') {
        const latest = loadDemoState();
        const res = transitionEntryInState(latest, {
          entryId,
          action,
          actor: 'reception',
        });
        if (!res.ok) {
          notify(res.message, 'error');
          return { ok: false, error: res.message };
        }
        commitDemo(res.state);
        if (res.snapshot) {
          pushUndoToast(res.snapshot.action_label, res.snapshot);
        }
        return { ok: true };
      }

      try {
        const snapshot = await updateEntryStatusRpc(entryId, action);
        await Promise.all([loadSupabaseAuthAndStaff(), broadcastLivePing()]);
        pushUndoToast(snapshot.action_label, snapshot);
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not update queue entry.';
        notify(msg, 'error');
        return { ok: false, error: msg };
      }
    },
    [
      mode,
      requireOnlineInLive,
      commitDemo,
      pushUndoToast,
      loadSupabaseAuthAndStaff,
      broadcastLivePing,
      notify,
    ]
  );

  const revealMobileWithAudit = useCallback(
    async (entryId: string) => {
      if (mode === 'demo') {
        const latest = loadDemoState();
        const res = recordMobileRevealInState(latest, {
          entryId,
          actorRole: 'reception',
        });
        if (!res.ok) {
          notify(res.message, 'error');
          return { ok: false, error: res.message };
        }
        commitDemo(res.state);
        return { ok: true, mobile: res.mobile };
      }

      try {
        const mobile = await logMobileRevealRpc(entryId);
        return { ok: true, mobile };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not reveal mobile.';
        notify(msg, 'error');
        return { ok: false, error: msg };
      }
    },
    [mode, commitDemo, notify]
  );

  const updateSettings = useCallback(
    async (patch: {
      bookings_open?: boolean;
      queue_paused?: boolean;
      session_override?: SessionOverride;
      break_duration_minutes?: number | null;
      delay_notice?: string;
      avg_consult_minutes?: number;
    }) => {
      const offlineErr = requireOnlineInLive();
      if (offlineErr) {
        notify(offlineErr, 'error');
        return { ok: false, error: offlineErr };
      }

      if (mode === 'demo') {
        const latest = loadDemoState();
        const next = updateSettingsInState(latest, {
          ...patch,
          actor: patch.bookings_open !== undefined ? 'reception' : 'doctor',
        });
        commitDemo(next);
        notify('Clinic settings updated.', 'success');
        return { ok: true };
      }

      try {
        const updated = await updateClinicSettingsRpc(clinicId, patch);
        setLiveStaffSettings(updated);
        await Promise.all([loadSupabaseAuthAndStaff(), broadcastLivePing()]);
        notify('Clinic settings updated.', 'success');
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not update settings.';
        notify(msg, 'error');
        return { ok: false, error: msg };
      }
    },
    [
      mode,
      clinicId,
      requireOnlineInLive,
      commitDemo,
      loadSupabaseAuthAndStaff,
      broadcastLivePing,
      notify,
    ]
  );

  const updateClinicProfile = useCallback(
    async (
      patch: Partial<
        Pick<
          Clinic,
          | 'full_address'
          | 'maps_url'
          | 'clinic_phone'
          | 'clinic_whatsapp'
          | 'doctor_credentials'
          | 'consultation_fee_note'
          | 'emergency_disclaimer'
        >
      >
    ) => {
      const offlineErr = requireOnlineInLive();
      if (offlineErr) {
        notify(offlineErr, 'error');
        return { ok: false, error: offlineErr };
      }

      if (mode === 'demo') {
        const latest = loadDemoState();
        const next = updateClinicProfileInState(latest, patch);
        commitDemo(next);
        notify('Clinic contact & trust details updated.', 'success');
        return { ok: true };
      }

      try {
        const updated = await updateClinicProfileRpc(clinicId, patch);
        setLiveStaffClinic(updated);
        await Promise.all([loadSupabaseAuthAndStaff(), broadcastLivePing()]);
        notify('Clinic contact & trust details updated.', 'success');
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not update clinic details.';
        notify(msg, 'error');
        return { ok: false, error: msg };
      }
    },
    [
      mode,
      clinicId,
      requireOnlineInLive,
      commitDemo,
      loadSupabaseAuthAndStaff,
      broadcastLivePing,
      notify,
    ]
  );

  const resetDemo = useCallback(() => {
    if (mode !== 'demo') return;
    const seeded = resetDemoState();
    setDemoState(seeded);
    notify('Demo queue reset to initial sample state.', 'info');
  }, [mode, notify]);

  const value = useMemo<QueueContextValue>(() => {
    if (mode === 'demo') {
      const today = getKolkataDateString();
      const summary = buildPublicClinicSummary(
        demoState.clinic,
        demoState.settings,
        demoState.entries
      );
      return {
        mode,
        clinicId: demoState.clinic.id,
        lang,
        setLang,
        isOnline,
        loading: false,
        error: null,
        lastUpdatedAt,
        realtimeStatus: isOnline ? 'connected' : 'stale',
        sessionExpired: false,
        retryLoad,
        refreshPublicSummary,
        clinic: demoState.clinic,
        settings: demoState.settings,
        publicSummary: summary,
        todayEntries: getTodayEntries(demoState.entries, today),
        staffUser: null,
        staffProfile: null,
        authLoading: false,
        signInStaff,
        signOutStaff,
        bookOnlineToken,
        addWalkInToken,
        fetchTracking,
        subscribeTrackingUpdates,
        cancelMyToken,
        callNext,
        performEntryAction,
        revealMobileWithAudit,
        updateSettings,
        updateClinicProfile,
        resetDemo,
        toasts,
        dismissToast,
        notify,
      };
    }

    return {
      mode,
      clinicId,
      lang,
      setLang,
      isOnline,
      loading,
      error,
      lastUpdatedAt,
      realtimeStatus: isOnline ? realtimeStatus : 'stale',
      sessionExpired,
      retryLoad,
      refreshPublicSummary,
      clinic: liveStaffClinic ?? liveSummary?.clinic ?? null,
      settings: liveStaffSettings ?? liveSummary?.settings ?? null,
      publicSummary: liveSummary,
      todayEntries: liveStaffEntries,
      staffUser,
      staffProfile,
      authLoading,
      signInStaff,
      signOutStaff,
      bookOnlineToken,
      addWalkInToken,
      fetchTracking,
      subscribeTrackingUpdates,
      cancelMyToken,
      callNext,
      performEntryAction,
      revealMobileWithAudit,
      updateSettings,
      updateClinicProfile,
      resetDemo,
      toasts,
      dismissToast,
      notify,
    };
  }, [
    mode,
    clinicId,
    demoState,
    lang,
    setLang,
    isOnline,
    loading,
    error,
    lastUpdatedAt,
    realtimeStatus,
    sessionExpired,
    retryLoad,
    refreshPublicSummary,
    liveStaffClinic,
    liveStaffSettings,
    liveSummary,
    liveStaffEntries,
    staffUser,
    staffProfile,
    authLoading,
    signInStaff,
    signOutStaff,
    bookOnlineToken,
    addWalkInToken,
    fetchTracking,
    subscribeTrackingUpdates,
    cancelMyToken,
    callNext,
    performEntryAction,
    revealMobileWithAudit,
    updateSettings,
    updateClinicProfile,
    resetDemo,
    toasts,
    dismissToast,
    notify,
  ]);

  return <QueueContext.Provider value={value}>{children}</QueueContext.Provider>;
}

export function useQueue(): QueueContextValue {
  const ctx = useContext(QueueContext);
  if (!ctx) {
    throw new Error('useQueue must be used inside QueueProvider');
  }
  return ctx;
}
