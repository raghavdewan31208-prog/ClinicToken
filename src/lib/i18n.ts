import type { ClinicStatus, EntryStatus, Language, VisitType } from '../types';

const LANG_STORAGE_KEY = 'nowait-clinic-lang';

export function getSavedLanguage(): Language {
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    return saved === 'hi' ? 'hi' : 'en';
  } catch {
    return 'en';
  }
}

export function saveLanguage(lang: Language): void {
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export interface FaqItem {
  q: string;
  a: string;
}

export interface PatientCopy {
  brandName: string;
  tagline: string;
  demoMode: string;
  liveMode: string;
  demoSingleBrowser: string;
  offlineDemoBanner: string;
  offlineLiveBanner: string;
  staffMenu: string;
  patientBookingLink: string;
  receptionLink: string;
  doctorLink: string;
  posterLink: string;
  privacyLink: string;
  termsLink: string;
  clinicSummaryAria: string;
  tokenStatusAria: string;
  languageSelectionAria: string;
  clinicStatus: Record<ClinicStatus, string>;
  timingsLabel: string;
  demoTimingsValue: string;
  delayNoticeTitle: string;
  currentToken: string;
  noCurrentToken: string;
  patientsWaiting: string;
  estimatedWaitNow: string;
  queuePausedShort: string;
  youAreNext: string;
  minutesUnit: string;
  lastUpdatedLabel: (time: string) => string;
  estimateBasisText: (avgMinutes: number) => string;
  staleDataWarning: (time: string) => string;
  reconnectingWarning: string;
  refreshSuccessToast: string;
  refreshFailedToast: string;
  bookYourToken: string;
  patientNameLabel: string;
  patientNamePlaceholder: string;
  mobileLabel: string;
  mobilePlaceholder: string;
  mobileHint: string;
  visitTypeLabel: string;
  visitType: Record<VisitType, string>;
  whatsappOptInLabel: string;
  whatsappOptInHint: string;
  privacyConsent: string;
  submitBooking: string;
  submitting: string;
  bookingsPausedTitle: string;
  bookingsPausedDesc: string;
  clinicClosedTitle: string;
  outsideSessionDesc: (nextSessionLabel: string) => string;
  forceClosedDesc: string;
  nextSessionPrefix: string;
  demoOutsideSessionTip: string;
  errors: {
    nameRequired: string;
    nameTooShort: string;
    nameTooLong: string;
    mobileRequired: string;
    mobileInvalid: string;
    offlineBlocked: string;
    genericError: string;
  };
  duplicateTitle: string;
  duplicateDesc: (tokenNumber: number) => string;
  openExistingTracking: string;
  bookingConfirmed: string;
  yourToken: string;
  firstNamePrivacyLabel: string;
  patientsAhead: string;
  estimatedWait: string;
  estimatedTurnTime: string;
  aroundTime: (time: string) => string;
  arrivalClose: (time: string) => string;
  arrivalFar: (time: string) => string;
  arrivalNow: string;
  pausedTrackingEstimate: string;
  refreshNow: string;
  refreshing: string;
  liveUpdatesActive: string;
  calledTurnAlertTitle: (tokenNumber: number) => string;
  calledTurnAlertBody: string;
  deliveryStatusTitle: string;
  deliveryBooked: (time: string) => string;
  deliveryCalled: (time: string | null) => string;
  deliveryCompleted: (time: string | null) => string;
  deliveryOptInYes: string;
  deliveryOptInNo: string;
  deliveryFallbackNote: string;
  whatsappClinicBtn: string;
  whatsappRequeueBtn: string;
  whatsappUnavailableNote: string;
  whatsappHonestHint: string;
  cancelTokenBtn: string;
  cancelConfirmTitle: string;
  cancelConfirmBody: string;
  confirmYesCancel: string;
  keepToken: string;
  bookAgainBtn: string;
  skippedTitle: string;
  skippedGuidance: string;
  previousDayTitle: (dateStr: string) => string;
  previousDayDesc: string;
  bookForTodayBtn: string;
  notFoundTitle: string;
  notFoundDesc: string;
  backToBookingBtn: string;
  entryStatusLabel: Record<EntryStatus | 'you_are_next', string>;
  entryStatusMeaning: Record<EntryStatus | 'you_are_next', string>;
  priorityBadge: string;
  loadingText: string;
  retryBtn: string;
  errorLoadingClinic: string;
  clinicDetailsTitle: string;
  addressLabel: string;
  directionsBtn: string;
  phoneLabel: string;
  credentialsLabel: string;
  feeNoteLabel: string;
  emergencyTitle: string;
  faqTitle: string;
  faqs: FaqItem[];
}

const en: PatientCopy = {
  brandName: 'NoWait Clinic',
  tagline: "Take your token from home. Arrive when it's your turn.",
  demoMode: 'Demo Mode',
  liveMode: 'Live Mode',
  demoSingleBrowser: 'Demo Mode uses fictional sample data in this browser only.',
  offlineDemoBanner: 'You are offline. Demo Mode continues to work locally in this browser.',
  offlineLiveBanner: 'You are offline. Queue actions are paused until your internet connection returns.',
  staffMenu: 'Demo Staff',
  patientBookingLink: 'Book Token',
  receptionLink: 'Reception',
  doctorLink: 'Doctor',
  posterLink: 'QR Poster',
  privacyLink: 'Privacy Policy',
  termsLink: 'Terms & Disclaimer',
  clinicSummaryAria: 'Clinic details and live queue summary',
  tokenStatusAria: 'Your live token status',
  languageSelectionAria: 'Language selection',
  clinicStatus: {
    open: 'Open',
    bookings_paused: 'Bookings Paused',
    queue_paused: 'Queue Paused',
    closed: 'Closed',
  },
  timingsLabel: 'Sessions (IST)',
  demoTimingsValue: '10:00 AM–1:00 PM and 6:00–9:00 PM',
  delayNoticeTitle: 'Notice from Clinic',
  currentToken: 'Current Token',
  noCurrentToken: 'Not started',
  patientsWaiting: 'Waiting',
  estimatedWaitNow: 'Est. Wait Now',
  queuePausedShort: 'Queue paused',
  youAreNext: "You're next",
  minutesUnit: 'min',
  lastUpdatedLabel: (time) => `Last updated: ${time} IST`,
  estimateBasisText: (avgMinutes) =>
    `Estimate = patients ahead × ~${avgMinutes} min avg consultation (approximate, not guaranteed).`,
  staleDataWarning: (time) =>
    `Live updates reconnecting — showing data from ${time} IST.`,
  reconnectingWarning: 'Reconnecting live updates...',
  refreshSuccessToast: 'Queue status refreshed.',
  refreshFailedToast: 'Refresh failed — check your connection.',
  bookYourToken: 'Take Your Token',
  patientNameLabel: 'Patient Name',
  patientNamePlaceholder: 'e.g. Rohan Verma',
  mobileLabel: 'Mobile Number (10 digits)',
  mobilePlaceholder: 'e.g. 9876543210',
  mobileHint: 'Used only to prevent duplicate tokens and support turn updates.',
  visitTypeLabel: 'Visit Type',
  visitType: {
    first_visit: 'First Visit',
    follow_up: 'Follow-up',
    report_review: 'Report Review',
    other: 'Other',
  },
  whatsappOptInLabel: 'Yes, allow WhatsApp/SMS turn updates for this token (optional)',
  whatsappOptInHint:
    'Reception can share pre-filled WhatsApp turn updates when configured; keep your tracking link open for live status.',
  privacyConsent:
    'We collect only your name, mobile number and visit type to manage your token. No medical records.',
  submitBooking: 'Get My Token',
  submitting: 'Booking token...',
  bookingsPausedTitle: 'New online bookings are currently paused',
  bookingsPausedDesc:
    'Patients already in the queue are still being seen. Please check back soon or speak to clinic reception.',
  clinicClosedTitle: 'Clinic is currently closed',
  outsideSessionDesc: (nextSessionLabel) =>
    `Advance booking outside active clinic sessions is not open. Please book when the next session starts: ${nextSessionLabel}.`,
  forceClosedDesc: 'The doctor has closed bookings for this session. Please try again during the next clinic session:',
  nextSessionPrefix: 'Next session:',
  demoOutsideSessionTip:
    'Demo tip: Current IST time is outside 10:00 AM–1:00 PM / 6:00–9:00 PM. Use Doctor Controls to Force Open Session for testing.',
  errors: {
    nameRequired: 'Please enter the patient name.',
    nameTooShort: 'Name must be at least 2 characters.',
    nameTooLong: 'Name must be 60 characters or fewer.',
    mobileRequired: 'Please enter your 10-digit mobile number.',
    mobileInvalid: 'Enter a valid 10-digit Indian mobile number starting with 6–9.',
    offlineBlocked: 'You are offline. Reconnect to book or update your token.',
    genericError: 'Something went wrong. Please try again.',
  },
  duplicateTitle: 'You already have an active token today',
  duplicateDesc: (tokenNumber) =>
    `This mobile number already has active Token #${tokenNumber} for today. Open your live tracking page below.`,
  openExistingTracking: 'Open my tracking page',
  bookingConfirmed: 'Token confirmed! Keep this private link open for live turn updates.',
  yourToken: 'Your Token',
  firstNamePrivacyLabel: 'First name shown for privacy',
  patientsAhead: 'Patients Ahead',
  estimatedWait: 'Estimated Wait',
  estimatedTurnTime: 'Estimated Turn',
  aroundTime: (time) => `around ${time}`,
  arrivalClose: (time) => `Please reach the clinic by ${time}`,
  arrivalFar: (time) => `You can wait at home for now. Reach around ${time}`,
  arrivalNow: 'Please proceed to the clinic now.',
  pausedTrackingEstimate: 'Queue is paused — estimates will update when it resumes.',
  refreshNow: 'Refresh',
  refreshing: 'Refreshing...',
  liveUpdatesActive: 'Live updates active',
  calledTurnAlertTitle: (tokenNumber) => `It's your turn — Token #${tokenNumber}!`,
  calledTurnAlertBody: 'Please proceed to the doctor’s consultation room now.',
  deliveryStatusTitle: 'Turn Update & Notification Status',
  deliveryBooked: (time) => `Booked at ${time} IST`,
  deliveryCalled: (time) => (time ? `Called at ${time} IST` : 'Waiting to be called'),
  deliveryCompleted: (time) => (time ? `Completed at ${time} IST` : 'Pending consultation'),
  deliveryOptInYes: 'WhatsApp updates opted in',
  deliveryOptInNo: 'WhatsApp updates not opted in',
  deliveryFallbackNote:
    'If automated SMS/WhatsApp push is unavailable, keep this private tracking page open — live updates refresh automatically.',
  whatsappClinicBtn: 'Send token on WhatsApp',
  whatsappRequeueBtn: 'Message reception on WhatsApp',
  whatsappUnavailableNote: 'Clinic WhatsApp number is not configured yet. Please contact reception in person or by phone.',
  whatsappHonestHint: 'Opens WhatsApp with a pre-filled message — it does not send automatically.',
  cancelTokenBtn: 'Cancel my token',
  cancelConfirmTitle: 'Cancel your token?',
  cancelConfirmBody: 'If you cancel now, your current spot in today’s queue will be released.',
  confirmYesCancel: 'Yes, cancel token',
  keepToken: 'Keep my token',
  bookAgainBtn: 'Book a new token',
  skippedTitle: 'Your turn was skipped',
  skippedGuidance:
    'Please contact clinic reception directly (or message on WhatsApp if configured) so they can place you back in the queue.',
  previousDayTitle: (dateStr) => `This token was for ${dateStr}`,
  previousDayDesc: 'Tokens apply only to the day they were booked. Please take a new token for today.',
  bookForTodayBtn: 'Book a token for today',
  notFoundTitle: 'Tracking link not found',
  notFoundDesc: 'This tracking link is invalid or unavailable. Please check your link or book a new token.',
  backToBookingBtn: 'Go to token booking',
  entryStatusLabel: {
    waiting: 'Waiting',
    you_are_next: "You're Next",
    in_consultation: 'In Consultation',
    completed: 'Completed',
    skipped: 'Skipped',
    no_show: 'No-show',
    cancelled: 'Cancelled',
  },
  entryStatusMeaning: {
    waiting: 'Your token is active in today’s queue.',
    you_are_next: 'You are next in line — please be ready near the clinic.',
    in_consultation: 'The doctor is seeing you now.',
    completed: 'Your consultation is complete. Thank you for visiting.',
    skipped: 'You were not present when called. Contact reception to re-queue.',
    no_show: 'Marked as did not arrive for consultation.',
    cancelled: 'You cancelled this token.',
  },
  priorityBadge: 'Priority',
  loadingText: 'Loading clinic queue...',
  retryBtn: 'Try again',
  errorLoadingClinic: 'Could not reach the clinic queue service.',
  clinicDetailsTitle: 'Clinic Information & Fee Note',
  addressLabel: 'Address',
  directionsBtn: 'Open in Google Maps',
  phoneLabel: 'Clinic Phone',
  credentialsLabel: 'Doctor Credentials',
  feeNoteLabel: 'Consultation Fee',
  emergencyTitle: 'Medical Emergency Notice',
  faqTitle: 'Frequently Asked Questions',
  faqs: [
    {
      q: 'Can I book a token before the clinic session opens?',
      a: 'No. Online tokens open only during active clinic sessions (10:00 AM–1:00 PM and 6:00–9:00 PM IST) so waiting estimates stay realistic.',
    },
    {
      q: 'How is my wait time estimated?',
      a: 'Estimated wait = patients ahead of you × average consultation minutes. It updates dynamically as patients finish and shows an honest range rather than an exact minute.',
    },
    {
      q: 'What if I arrive late and get skipped?',
      a: 'Speak to reception at the clinic desk. Reception can re-queue a skipped token to the end of the normal waiting line.',
    },
    {
      q: 'Do you store my prescriptions or medical records?',
      a: 'No. NoWait Clinic stores only your name, mobile number, and visit type to run the queue.',
    },
  ],
};

const hi: PatientCopy = {
  brandName: 'NoWait Clinic',
  tagline: 'घर से टोकन लें, अपनी बारी आने पर ही पहुँचें।',
  demoMode: 'डेमो मोड',
  liveMode: 'लाइव मोड',
  demoSingleBrowser: 'डेमो मोड केवल इसी ब्राउज़र में काल्पनिक डेटा के साथ चलता है।',
  offlineDemoBanner: 'इंटरनेट बंद है। डेमो मोड आपके इसी ब्राउज़र में चलता रहेगा।',
  offlineLiveBanner: 'इंटरनेट बंद है। नेटवर्क आने तक कतार से जुड़े बदलाव रुके रहेंगे।',
  staffMenu: 'डेमो स्टाफ',
  patientBookingLink: 'टोकन बुक करें',
  receptionLink: 'रिसेप्शन',
  doctorLink: 'डॉक्टर',
  posterLink: 'QR पोस्टर',
  privacyLink: 'गोपनीयता नीति',
  termsLink: 'नियम व चेतावनी',
  clinicSummaryAria: 'क्लिनिक विवरण और लाइव कतार सारांश',
  tokenStatusAria: 'आपका लाइव टोकन स्टेटस',
  languageSelectionAria: 'भाषा चुनें',
  clinicStatus: {
    open: 'खुला है',
    bookings_paused: 'बुकिंग रुकी है',
    queue_paused: 'कतार रुकी है',
    closed: 'बंद है',
  },
  timingsLabel: 'क्लिनिक सत्र (IST)',
  demoTimingsValue: 'सुबह 10:00 – दोपहर 1:00 और शाम 6:00 – रात 9:00',
  delayNoticeTitle: 'क्लिनिक से सूचना',
  currentToken: 'वर्तमान टोकन',
  noCurrentToken: 'अभी शुरू नहीं',
  patientsWaiting: 'प्रतीक्षा में',
  estimatedWaitNow: 'अनुमानित समय',
  queuePausedShort: 'कतार रुकी है',
  youAreNext: 'अगली बारी आपकी',
  minutesUnit: 'मिनट',
  lastUpdatedLabel: (time) => `अंतिम अपडेट: ${time} IST`,
  estimateBasisText: (avgMinutes) =>
    `अनुमान = आपसे आगे मरीज़ × ~${avgMinutes} मिनट औसत जाँच समय (यह लगभग समय है, पक्का नहीं)।`,
  staleDataWarning: (time) =>
    `लाइव अपडेट फिर से जुड़ रहा है — ${time} IST का डेटा दिख रहा है।`,
  reconnectingWarning: 'लाइव अपडेट फिर से जोड़ा जा रहा है...',
  refreshSuccessToast: 'कतार की स्थिति रिफ्रेश हो गई।',
  refreshFailedToast: 'रिफ्रेश नहीं हो पाया — इंटरनेट जाँचें।',
  bookYourToken: 'अपना टोकन लें',
  patientNameLabel: 'मरीज़ का नाम',
  patientNamePlaceholder: 'जैसे: रोहन वर्मा',
  mobileLabel: 'मोबाइल नंबर (10 अंक)',
  mobilePlaceholder: 'जैसे: 9876543210',
  mobileHint: 'केवल डुप्लीकेट टोकन रोकने और बारी की जानकारी देने के लिए।',
  visitTypeLabel: 'आने का कारण',
  visitType: {
    first_visit: 'पहली बार जाँच',
    follow_up: 'दोबारा जाँच (फ़ॉलो-अप)',
    report_review: 'रिपोर्ट दिखाना',
    other: 'अन्य',
  },
  whatsappOptInLabel: 'हाँ, इस टोकन के लिए WhatsApp/SMS अपडेट की अनुमति दें (वैकल्पिक)',
  whatsappOptInHint:
    'क्लिनिक WhatsApp सेट होने पर रिसेप्शन संदेश भेज सकता है; लाइव स्थिति के लिए यह पेज खुला रखें।',
  privacyConsent:
    'हम टोकन प्रबंधन के लिए केवल आपका नाम, मोबाइल नंबर और आने का कारण लेते हैं। कोई मेडिकल रिकॉर्ड नहीं।',
  submitBooking: 'मेरा टोकन बुक करें',
  submitting: 'टोकन बन रहा है...',
  bookingsPausedTitle: 'नई ऑनलाइन बुकिंग अभी रुकी हुई है',
  bookingsPausedDesc:
    'कतार में जुड़े मरीज़ों की जाँच जारी है। कृपया थोड़ी देर बाद देखें या क्लिनिक रिसेप्शन पर बात करें।',
  clinicClosedTitle: 'क्लिनिक अभी बंद है',
  outsideSessionDesc: (nextSessionLabel) =>
    `सत्र समय के बाहर एडवांस टोकन बुकिंग उपलब्ध नहीं है। कृपया अगला सत्र शुरू होने पर बुक करें: ${nextSessionLabel}।`,
  forceClosedDesc: 'डॉक्टर ने इस सत्र की बुकिंग बंद कर दी है। कृपया अगले क्लिनिक समय पर प्रयास करें:',
  nextSessionPrefix: 'अगला सत्र:',
  demoOutsideSessionTip:
    'डेमो टिप: अभी IST समय 10:00 AM–1:00 PM / 6:00–9:00 PM सत्र के बाहर है। टेस्टिंग के लिए डॉक्टर पेज से सत्र चालू कर सकते हैं।',
  errors: {
    nameRequired: 'कृपया मरीज़ का नाम लिखें।',
    nameTooShort: 'नाम कम से कम 2 अक्षरों का होना चाहिए।',
    nameTooLong: 'नाम 60 अक्षरों से ज़्यादा नहीं होना चाहिए।',
    mobileRequired: 'कृपया अपना 10 अंकों का मोबाइल नंबर लिखें।',
    mobileInvalid: 'कृपया 6 से 9 से शुरू होने वाला सही 10 अंकों का नंबर लिखें।',
    offlineBlocked: 'इंटरनेट बंद है। टोकन बुक या अपडेट करने के लिए इंटरनेट चालू करें।',
    genericError: 'कुछ गड़बड़ हो गई। कृपया फिर से प्रयास करें।',
  },
  duplicateTitle: 'आज का एक टोकन पहले से बना हुआ है',
  duplicateDesc: (tokenNumber) =>
    `इस मोबाइल नंबर पर आज टोकन #${tokenNumber} पहले से सक्रिय है। नीचे अपना लाइव पेज खोलें।`,
  openExistingTracking: 'मेरा टोकन पेज खोलें',
  bookingConfirmed: 'टोकन बुक हो गया! लाइव अपडेट देखने के लिए यह पेज खुला रखें।',
  yourToken: 'आपका टोकन',
  firstNamePrivacyLabel: 'गोपनीयता के लिए केवल पहला नाम दिखाया गया है',
  patientsAhead: 'आपसे आगे मरीज़',
  estimatedWait: 'अनुमानित इंतज़ार',
  estimatedTurnTime: 'बारी का समय',
  aroundTime: (time) => `लगभग ${time}`,
  arrivalClose: (time) => `कृपया ${time} तक क्लिनिक पहुँच जाएँ`,
  arrivalFar: (time) => `अभी आप घर पर इंतज़ार कर सकते हैं। लगभग ${time} तक पहुँचें`,
  arrivalNow: 'कृपया अब क्लिनिक के अंदर पहुँचें।',
  pausedTrackingEstimate: 'कतार रुकी हुई है — शुरू होते ही नया समय दिखेगा।',
  refreshNow: 'रिफ्रेश करें',
  refreshing: 'रिफ्रेश हो रहा है...',
  liveUpdatesActive: 'लाइव अपडेट चालू हैं',
  calledTurnAlertTitle: (tokenNumber) => `आपकी बारी आ गई है — टोकन #${tokenNumber}!`,
  calledTurnAlertBody: 'कृपया अभी डॉक्टर के जाँच कक्ष में जाएँ।',
  deliveryStatusTitle: 'अपडेट व सूचना की स्थिति',
  deliveryBooked: (time) => `टोकन बुक हुआ: ${time} IST`,
  deliveryCalled: (time) => (time ? `पुकारा गया: ${time} IST` : 'बारी आने की प्रतीक्षा'),
  deliveryCompleted: (time) => (time ? `जाँच पूरी: ${time} IST` : 'जाँच बाकी है'),
  deliveryOptInYes: 'WhatsApp अपडेट की सहमति दी गई',
  deliveryOptInNo: 'WhatsApp अपडेट के लिए सहमति नहीं',
  deliveryFallbackNote:
    'यदि स्वचालित SMS/WhatsApp उपलब्ध न हो, तो यह ट्रैकिंग पेज खुला रखें — बारी की जानकारी अपने-आप अपडेट होती रहेगी।',
  whatsappClinicBtn: 'WhatsApp पर टोकन भेजें',
  whatsappRequeueBtn: 'रिसेप्शन को WhatsApp संदेश भेजें',
  whatsappUnavailableNote: 'क्लिनिक का WhatsApp नंबर अभी सेट नहीं है। कृपया रिसेप्शन या फ़ोन पर संपर्क करें।',
  whatsappHonestHint: 'पहले से लिखा संदेश WhatsApp में खुलता है — अपने-आप नहीं जाता।',
  cancelTokenBtn: 'मेरा टोकन रद्द करें',
  cancelConfirmTitle: 'क्या आप टोकन रद्द करना चाहते हैं?',
  cancelConfirmBody: 'रद्द करने पर आज की कतार से आपकी बारी हट जाएगी।',
  confirmYesCancel: 'हाँ, टोकन रद्द करें',
  keepToken: 'टोकन रहने दें',
  bookAgainBtn: 'नया टोकन बुक करें',
  skippedTitle: 'आपकी बारी स्किप हो गई है',
  skippedGuidance:
    'कृपया क्लिनिक रिसेप्शन पर बात करें ताकि आपको फिर से कतार में जोड़ा जा सके।',
  previousDayTitle: (dateStr) => `यह टोकन ${dateStr} का था`,
  previousDayDesc: 'टोकन केवल उसी दिन के लिए मान्य होता है। कृपया आज के लिए नया टोकन लें।',
  bookForTodayBtn: 'आज का नया टोकन लें',
  notFoundTitle: 'टोकन लिंक नहीं मिला',
  notFoundDesc: 'यह ट्रैकिंग लिंक गलत है या उपलब्ध नहीं है। कृपया लिंक जाँचें या नया टोकन लें।',
  backToBookingBtn: 'टोकन बुकिंग पर जाएँ',
  entryStatusLabel: {
    waiting: 'प्रतीक्षा में',
    you_are_next: 'अगली बारी आपकी',
    in_consultation: 'जाँच चल रही है',
    completed: 'जाँच पूरी हुई',
    skipped: 'स्किप हुआ',
    no_show: 'नहीं पहुँचे',
    cancelled: 'रद्द किया गया',
  },
  entryStatusMeaning: {
    waiting: 'आपका टोकन आज की कतार में सक्रिय है।',
    you_are_next: 'अगली बारी आपकी है — कृपया क्लिनिक के पास तैयार रहें।',
    in_consultation: 'डॉक्टर अभी आपकी जाँच कर रहे हैं।',
    completed: 'आपकी जाँच पूरी हो चुकी है। धन्यवाद।',
    skipped: 'पुकारने पर आप मौजूद नहीं थे। दोबारा जुड़ने के लिए रिसेप्शन से मिलें।',
    no_show: 'जाँच के लिए न पहुँचने के रूप में दर्ज।',
    cancelled: 'आपने यह टोकन रद्द कर दिया है।',
  },
  priorityBadge: 'प्राथमिकता',
  loadingText: 'क्लिनिक कतार लोड हो रही है...',
  retryBtn: 'फिर कोशिश करें',
  errorLoadingClinic: 'क्लिनिक कतार सेवा से संपर्क नहीं हो पाया।',
  clinicDetailsTitle: 'क्लिनिक जानकारी व शुल्क विवरण',
  addressLabel: 'पता',
  directionsBtn: 'Google Maps में रास्ता देखें',
  phoneLabel: 'क्लिनिक फ़ोन',
  credentialsLabel: 'डॉक्टर योग्यता',
  feeNoteLabel: 'परामर्श शुल्क',
  emergencyTitle: 'आपातकालीन चेतावनी',
  faqTitle: 'अक्सर पूछे जाने वाले सवाल',
  faqs: [
    {
      q: 'क्या मैं क्लिनिक खुलने से पहले एडवांस टोकन ले सकता हूँ?',
      a: 'नहीं। ऑनलाइन टोकन केवल चालू सत्र (सुबह 10:00–1:00 और शाम 6:00–9:00 IST) के दौरान ही बुक होते हैं ताकि इंतज़ार का अनुमान सही रहे।',
    },
    {
      q: 'इंतज़ार का समय कैसे निकाला जाता है?',
      a: 'अनुमानित समय = आपसे आगे मरीज़ × औसत जाँच मिनट। हर जाँच पूरी होने पर यह रेंज अपने-आप अपडेट होती है।',
    },
    {
      q: 'अगर बारी निकल जाए (स्किप हो जाए) तो क्या करें?',
      a: 'क्लिनिक रिसेप्शन डेस्क पर संपर्क करें। रिसेप्शन स्किप हुए टोकन को सामान्य कतार के अंत में दोबारा जोड़ सकता है।',
    },
    {
      q: 'क्या यहाँ मेरी मेडिकल रिपोर्ट या पर्ची सेव होती है?',
      a: 'नहीं। NoWait Clinic केवल कतार चलाने के लिए आपका नाम, मोबाइल नंबर और आने का कारण लेता है।',
    },
  ],
};

export function getPatientCopy(lang: Language): PatientCopy {
  return lang === 'hi' ? hi : en;
}
