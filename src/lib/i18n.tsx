import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type Lang = 'bn' | 'en';

const STR: Record<Lang, Record<string, string>> = {
  en: {
    brand: 'ARJUN HAIRCUT',
    tagline: 'Barber Studio',
    liveQueue: 'Live Queue',
    reconnecting: 'Reconnecting…',
    bookingOpen: 'Booking Open',
    salonOpen: 'Salon Open',
    salonClosed: 'Salon Closed',
    hoursLine: 'Open {open} – {close} · Booking from {book}',
    statsWaiting: 'Waiting',
    statsInService: 'In Service',
    statsCompleted: 'Completed',
    statsTotal: 'Total Today',
    bookYourQueue: 'Book Your Queue',
    checkStatus: 'Already booked? Check my status',
    inChairNow: 'In the chair now',
    liveQueueTitle: 'Live Queue',
    updatesAuto: 'updates automatically',
    emptyQueueTitle: 'No one in the queue yet',
    emptyQueueBody: 'Be the first — your seat is waiting.',
    walkinsNote: 'Walk-ins welcome · Cash & bKash',
    adminAccess: 'Admin Access',
    queueShort: 'Queue',
    est: 'est.',
    started: 'started',
    markCompleted: 'Mark Completed',
    markCancelled: 'Cancelled',
    stWaiting: 'Waiting',
    stInService: 'In Service',
    stCompleted: 'Completed',
    stSkipped: 'Skipped',
    stCancelled: 'Cancelled',
    bookTitle: 'Book Your Queue',
    bookSub: 'No account. No app. Just your name and number.',
    yourName: 'Your name',
    namePlaceholder: 'e.g. Rakib Hasan',
    mobileNumber: 'Mobile number',
    phonePlaceholder: '01XXXXXXXXX',
    phoneHint: 'Used only to find your booking. Never shown publicly.',
    continueBtn: 'Continue',
    confirmTitle: 'Confirm Booking',
    confirmSub: 'Please check your details before we reserve your spot.',
    nameLabel: 'Name',
    mobileLabel: 'Mobile',
    haircutLabel: 'Haircut',
    haircutToday: "Today's queue",
    whenLabel: 'When will you come?',
    whenNow: 'Now — live queue',
    whenLater: 'Pick a time slot',
    timeLabel: 'Time',
    nowOption: 'Now',
    slotNote: 'Pick a slot — your estimated time will be that clock time.',
    confirmNote:
      'Your queue number will be assigned the moment you confirm. Please arrive on time — if you miss your turn the barber may skip you.',
    confirmBooking: 'Confirm Booking',
    confirming: 'Confirming…',
    editDetails: 'Edit details',
    confirmedTitle: 'Your Queue Is Confirmed!',
    yourQueue: 'Your Queue',
    barberLabel: 'Barber',
    peopleAhead: 'People ahead',
    estWait: 'Estimated wait',
    estStart: 'Estimated start',
    inServiceSince: 'In service since',
    queueNumberLabel: 'Queue number',
    backToLiveQueue: 'Back to Live Queue',
    myBooking: 'My Booking',
    myBookingSub: 'Enter the mobile number you booked with.',
    checkMyQueue: 'Check My Queue',
    checking: 'Checking…',
    checkAnother: 'Check another number',
    pinTitle: 'Enter PIN',
    pinSub: '4-digit staff PIN to confirm this action.',
    pinWrong: 'Wrong PIN. Try again.',
    pinConfirmBtn: 'Confirm',
    pinCancelBtn: 'Cancel',
    completePinTitle: 'Mark queue #{q} completed?',
    completePinSub: '{name} · {barber}',
    cancelPinTitle: 'Cancel queue #{q}?',
    cancelPinSub: '{name} will be removed from the queue.',
    bookingClosed: 'Booking is closed.',
    watchLive: 'You can still watch the live queue below.',
    adminAccessTitle: 'Admin Access',
    adminAccessSub: 'Enter the salon PIN to manage the queue.',
    unlock: 'Unlock Dashboard',
    backToLive: 'Back to live queue',
    dashboard: 'Admin Dashboard',
    logout: 'Logout',
    statWaitingShort: 'Waiting',
    statInChair: 'In chair',
    statDone: 'Done',
    statTotal: 'Total',
    closedBanner: 'Queue is CLOSED — online booking is disabled.',
    pausedBanner: 'Online booking is PAUSED — walk-ins only.',
    pauseBooking: 'Pause online booking',
    resumeBooking: 'Resume online booking',
    closeQueue: 'Close queue for today',
    reopenQueue: 'Reopen queue',
    groupInService: 'In Service',
    groupWaiting: 'Waiting',
    groupCompleted: 'Completed',
    groupSkipped: 'Skipped',
    groupCancelled: 'Cancelled',
    noWaiting: 'No one waiting.',
    noCompleted: 'Nothing completed yet.',
    startService: 'Start Service',
    skipBtn: 'Skip',
    cancelBtn: 'Cancel',
    moveUp: 'Move up',
    moveDown: 'Move down',
    reassign: 'Reassign barber…',
    completeBtn: 'Complete',
    restore: 'Restore to Queue',
    confirmCompleteTitle: 'Complete queue #{q}?',
    confirmCompleteMsg: '{name} is done with {barber}. This frees the barber for the next customer.',
    confirmCompleteBtn: 'Complete Service',
    confirmSkipTitle: 'Skip queue #{q}?',
    confirmSkipMsg: '{name} will be moved to skipped. You can restore them later.',
    confirmSkipBtn: 'Skip Customer',
    confirmCancelTitle: 'Cancel queue #{q}?',
    confirmCancelMsg: "{name}'s booking will be cancelled.",
    confirmCancelBtn: 'Cancel Booking',
    confirmCloseTitle: 'Close the queue?',
    confirmCloseMsg:
      'New online bookings will stop for today. Existing customers stay in the queue.',
    confirmCloseBtn: 'Close Queue',
    addWalkin: 'Add Walk-in',
    walkinNamePH: 'Customer name',
    walkinPhonePH: 'Mobile (optional)',
    addBtn: 'Add',
    adding: 'Adding…',
    walkinBarber: 'Barber (optional)',
    walkinBarberAuto: 'Auto — least busy',
    walkInAdded: 'Walk-in added — queue #{q}',
    toastDone: 'Done',
    toastFail: 'Action failed',
    barbersTitle: 'Barbers',
    barberLoad: '{w} min load · {c} waiting',
    activeLabel: 'Active',
    inactiveLabel: 'Inactive',
    durationTitle: 'Haircut Duration',
    minUnit: 'min',
    setCustom: 'Set custom',
    durationHint:
      'Current: {d} minutes per haircut. Used to estimate wait times and to balance customers across barbers.',
    qrTitle: 'QR Code',
    qrHint: 'Customers scan this to open the live queue.',
    downloadPng: 'Download PNG',
    printQr: 'Print QR',
    qrTip: 'Tip: print and tape it to the front door or mirror.',
    loadingQueue: 'Loading live queue',
    cantReach: "Can't reach the salon",
    tryAgain: 'Try Again',
    connectionLost: 'Connection lost — reconnecting…',
    errName: 'Please enter your name.',
    errPhone: 'Please enter a valid mobile number.',
    errGeneric: 'Something went wrong. Please try again.',
    errBookFailed: 'Could not complete booking. Please try again.',
  },
  bn: {
    brand: 'অর্জুন হেয়ারকাট',
    tagline: 'বারবার স্টুডিও',
    liveQueue: 'লাইভ কিউ',
    reconnecting: 'পুনঃসংযোগ হচ্ছে…',
    bookingOpen: 'বুকিং চালু',
    salonOpen: 'সেলুন খোলা',
    salonClosed: 'সেলুন বন্ধ',
    hoursLine: 'খোলা {open} – {close} · বুকিং {book} থেকে',
    statsWaiting: 'অপেক্ষায়',
    statsInService: 'সার্ভিসে',
    statsCompleted: 'সম্পন্ন',
    statsTotal: 'আজ মোট',
    bookYourQueue: 'কিউ বুক করুন',
    checkStatus: 'আগেই বুক করেছেন? স্ট্যাটাস দেখুন',
    inChairNow: 'এখন চেয়ারে',
    liveQueueTitle: 'লাইভ কিউ',
    updatesAuto: 'স্বয়ংক্রিয়ভাবে আপডেট হয়',
    emptyQueueTitle: 'এখনো কেউ কিউতে নেই',
    emptyQueueBody: 'প্রথম হোন — আপনার সিট অপেক্ষা করছে।',
    walkinsNote: 'ওয়াক-ইন স্বাগতম · নগদ ও বিকাশ',
    adminAccess: 'অ্যাডমিন অ্যাক্সেস',
    queueShort: 'কিউ',
    est: 'আনুমানিক',
    started: 'শুরু',
    markCompleted: 'সম্পন্ন করুন',
    markCancelled: 'বাতিল করুন',
    stWaiting: 'অপেক্ষমাণ',
    stInService: 'সার্ভিসে',
    stCompleted: 'সম্পন্ন',
    stSkipped: 'এড়িয়ে গেছে',
    stCancelled: 'বাতিল',
    bookTitle: 'কিউ বুক করুন',
    bookSub: 'অ্যাকাউন্ট নয়, অ্যাপ নয় — শুধু নাম আর মোবাইল নম্বর।',
    yourName: 'আপনার নাম',
    namePlaceholder: 'যেমন: রাকিব হাসান',
    mobileNumber: 'মোবাইল নম্বর',
    phonePlaceholder: '01XXXXXXXXX',
    phoneHint: 'শুধু আপনার বুকিং খুঁজতে ব্যবহৃত হয়। কখনো প্রকাশ্যে দেখানো হয় না।',
    continueBtn: 'চালিয়ে যান',
    confirmTitle: 'বুকিং নিশ্চিত করুন',
    confirmSub: 'সিট রাখার আগে তথ্যগুলো একবার দেখে নিন।',
    nameLabel: 'নাম',
    mobileLabel: 'মোবাইল',
    haircutLabel: 'হেয়ারকাট',
    haircutToday: 'আজকের কিউ',
    whenLabel: 'কখন আসবেন?',
    whenNow: 'এখনই — লাইভ কিউ',
    whenLater: 'সময় স্লট বেছে নিন',
    timeLabel: 'সময়',
    nowOption: 'এখনই',
    slotNote: 'একটা স্লট বেছে নিন — আপনার আনুমানিক সময় ওই ঘড়ির সময়টাই হবে।',
    confirmNote:
      'নিশ্চিত করার সাথে সাথেই আপনার কিউ নম্বর দেওয়া হবে। সময়মতো আসুন — আপনার পালা মিস করলে বারবার আপনাকে এড়িয়ে যেতে পারেন।',
    confirmBooking: 'বুকিং নিশ্চিত করুন',
    confirming: 'নিশ্চিত হচ্ছে…',
    editDetails: 'তথ্য বদলান',
    confirmedTitle: 'আপনার কিউ নিশ্চিত হয়েছে!',
    yourQueue: 'আপনার কিউ',
    barberLabel: 'বারবার',
    peopleAhead: 'আপনার আগে',
    estWait: 'আনুমানিক অপেক্ষা',
    estStart: 'শুরুর আনুমানিক সময়',
    inServiceSince: 'সার্ভিস শুরু',
    queueNumberLabel: 'কিউ নম্বর',
    backToLiveQueue: 'লাইভ কিউতে ফিরুন',
    myBooking: 'আমার বুকিং',
    myBookingSub: 'যে মোবাইল নম্বর দিয়ে বুক করেছিলেন সেটি দিন।',
    checkMyQueue: 'আমার কিউ দেখুন',
    checking: 'দেখা হচ্ছে…',
    checkAnother: 'অন্য নম্বর দিয়ে দেখুন',
    pinTitle: 'পিন দিন',
    pinSub: 'এই কাজটি নিশ্চিত করতে ৪ ডিজিটের স্টাফ পিন দিন।',
    pinWrong: 'ভুল পিন। আবার চেষ্টা করুন।',
    pinConfirmBtn: 'নিশ্চিত করুন',
    pinCancelBtn: 'বাতিল',
    completePinTitle: 'কিউ #{q} সম্পন্ন করবেন?',
    completePinSub: '{name} · {barber}',
    cancelPinTitle: 'কিউ #{q} বাতিল করবেন?',
    cancelPinSub: '{name}-কে কিউ থেকে বাদ দেওয়া হবে।',
    bookingClosed: 'বুকিং বন্ধ আছে।',
    watchLive: 'নিচে লাইভ কিউ দেখতে পারবেন।',
    adminAccessTitle: 'অ্যাডমিন অ্যাক্সেস',
    adminAccessSub: 'কিউ ম্যানেজ করতে সেলুন পিন দিন।',
    unlock: 'ড্যাশবোর্ড খুলুন',
    backToLive: 'লাইভ কিউতে ফিরুন',
    dashboard: 'অ্যাডমিন ড্যাশবোর্ড',
    logout: 'লগআউট',
    statWaitingShort: 'অপেক্ষায়',
    statInChair: 'চেয়ারে',
    statDone: 'সম্পন্ন',
    statTotal: 'মোট',
    closedBanner: 'কিউ বন্ধ — অনলাইন বুকিং বন্ধ আছে।',
    pausedBanner: 'অনলাইন বুকিং বিরতিতে — শুধু ওয়াক-ইন।',
    pauseBooking: 'অনলাইন বুকিং থামান',
    resumeBooking: 'অনলাইন বুকিং চালু করুন',
    closeQueue: 'আজকের কিউ বন্ধ করুন',
    reopenQueue: 'কিউ আবার খুলুন',
    groupInService: 'সার্ভিসে',
    groupWaiting: 'অপেক্ষমাণ',
    groupCompleted: 'সম্পন্ন',
    groupSkipped: 'এড়িয়ে গেছে',
    groupCancelled: 'বাতিল',
    noWaiting: 'কেউ অপেক্ষায় নেই।',
    noCompleted: 'এখনো কিছু সম্পন্ন হয়নি।',
    startService: 'সার্ভিস শুরু',
    skipBtn: 'এড়িয়ে যান',
    cancelBtn: 'বাতিল',
    moveUp: 'উপরে নিন',
    moveDown: 'নিচে নিন',
    reassign: 'বারবার বদলান…',
    completeBtn: 'সম্পন্ন',
    restore: 'কিউতে ফেরান',
    confirmCompleteTitle: 'কিউ #{q} সম্পন্ন করবেন?',
    confirmCompleteMsg: '{name}-এর কাজ শেষ — {barber} এখন পরের কাস্টমারের জন্য মুক্ত।',
    confirmCompleteBtn: 'সম্পন্ন করুন',
    confirmSkipTitle: 'কিউ #{q} এড়িয়ে যাবেন?',
    confirmSkipMsg: '{name}-কে এড়িয়ে যাওয়া হিসেবে রাখা হবে। পরে ফেরত আনতে পারবেন।',
    confirmSkipBtn: 'এড়িয়ে যান',
    confirmCancelTitle: 'কিউ #{q} বাতিল করবেন?',
    confirmCancelMsg: '{name}-এর বুকিং বাতিল হবে।',
    confirmCancelBtn: 'বুকিং বাতিল',
    confirmCloseTitle: 'কিউ বন্ধ করবেন?',
    confirmCloseMsg: 'আজকের জন্য নতুন অনলাইন বুকিং বন্ধ হবে। বিদ্যমান কাস্টমাররা কিউতে থাকবে।',
    confirmCloseBtn: 'কিউ বন্ধ করুন',
    addWalkin: 'ওয়াক-ইন যোগ করুন',
    walkinNamePH: 'কাস্টমারের নাম',
    walkinPhonePH: 'মোবাইল (ঐচ্ছিক)',
    addBtn: 'যোগ করুন',
    adding: 'যোগ হচ্ছে…',
    walkinBarber: 'বারবার (ঐচ্ছিক)',
    walkinBarberAuto: 'অটো — সবচেয়ে কম লোড',
    walkInAdded: 'ওয়াক-ইন যোগ হয়েছে — কিউ #{q}',
    toastDone: 'সম্পন্ন',
    toastFail: 'কাজটি হয়নি',
    barbersTitle: 'বারবার',
    barberLoad: '{w} মিনিট লোড · {c} অপেক্ষমাণ',
    activeLabel: 'সক্রিয়',
    inactiveLabel: 'নিষ্ক্রিয়',
    durationTitle: 'হেয়ারকাটের সময়',
    minUnit: 'মিনিট',
    setCustom: 'সেট করুন',
    durationHint:
      'বর্তমান: প্রতি হেয়ারকাটে {d} মিনিট। অপেক্ষার সময় হিসাব ও বারবারদের মধ্যে কাস্টমার ভাগে এটি ব্যবহৃত হয়।',
    qrTitle: 'কিউআর কোড',
    qrHint: 'কাস্টমাররা স্ক্যান করে লাইভ কিউ খুলবে।',
    downloadPng: 'PNG ডাউনলোড',
    printQr: 'কিউআর প্রিন্ট',
    qrTip: 'টিপ: প্রিন্ট করে সামনের দরজা বা আয়নায় লাগিয়ে দিন।',
    loadingQueue: 'লাইভ কিউ লোড হচ্ছে',
    cantReach: 'সেলুনের সাথে যুক্ত হওয়া যাচ্ছে না',
    tryAgain: 'আবার চেষ্টা করুন',
    connectionLost: 'সংযোগ বিচ্ছিন্ন — পুনঃসংযোগ হচ্ছে…',
    errName: 'আপনার নাম লিখুন।',
    errPhone: 'সঠিক মোবাইল নম্বর দিন।',
    errGeneric: 'কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করুন।',
    errBookFailed: 'বুকিং সম্পন্ন হয়নি। আবার চেষ্টা করুন।',
  },
};

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toBn(value: string | number): string {
  return String(value).replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]);
}

export function localizeNum(value: string | number, lang: Lang): string {
  return lang === 'bn' ? toBn(value) : String(value);
}

interface I18n {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
  n: (value: string | number) => string;
}

const Ctx = createContext<I18n>({
  lang: 'bn',
  setLang: () => {},
  t: (k) => k,
  n: (v) => String(v),
});

const STORAGE_KEY = 'ofh-lang';

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'en' || saved === 'bn') return saved;
    } catch {
      /* ignore */
    }
    return 'bn';
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      /* ignore */
    }
    document.documentElement.lang = lang;
    document.title = lang === 'bn' ? 'অর্জুন হেয়ারকাট — লাইভ কিউ' : 'ARJUN HAIRCUT — Live Queue';
  }, [lang]);

  const setLang = (l: Lang) => setLangState(l);

  const t = (key: string, vars?: Record<string, string | number>) => {
    let out = STR[lang][key] ?? STR.en[key] ?? key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        out = out.replaceAll(`{${k}}`, String(v));
      }
    }
    return out;
  };

  const n = (value: string | number) => localizeNum(value, lang);

  return <Ctx.Provider value={{ lang, setLang, t, n }}>{children}</Ctx.Provider>;
}

export function useI18n(): I18n {
  return useContext(Ctx);
}

export function LanguageSwitcher() {
  const { lang, setLang } = useI18n();
  return (
    <div className="inline-flex overflow-hidden rounded-full border border-charcoal-600 text-[10px] font-semibold">
      <button
        onClick={() => setLang('bn')}
        className={`px-2.5 py-1.5 tracking-wide transition ${
          lang === 'bn' ? 'bg-brass-500 text-charcoal-950' : 'text-cream-400'
        }`}
        aria-pressed={lang === 'bn'}
      >
        বাংলা
      </button>
      <button
        onClick={() => setLang('en')}
        className={`px-2.5 py-1.5 tracking-wide transition ${
          lang === 'en' ? 'bg-brass-500 text-charcoal-950' : 'text-cream-400'
        }`}
        aria-pressed={lang === 'en'}
      >
        EN
      </button>
    </div>
  );
}
