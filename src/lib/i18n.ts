export type SupportedLocale = 'en' | 'te';

/**
 * Centralized translation dictionary.
 * English is active for MVP; Telugu ('te') keys can be added later without refactoring UI.
 */
export const COPY = {
  en: {
    appTagline: 'Local Parcel Pickup & Drop · Elamanchili',
    strictNotice:
      'Strictly for parcel pickup & drop between nearby villages. Not food, grocery, passenger ride, or long-distance courier.',
    offlineBanner:
      'You appear to be offline. Saved form entries are kept; reconnect to submit or refresh.',
    loading: 'Loading...',
    retry: 'Retry',
    back: 'Back',
    save: 'Save',
    cancel: 'Cancel',
    submit: 'Submit',
    noBookings: 'No bookings yet.',
  },
} as const;

export function t(key: keyof typeof COPY.en, _locale: SupportedLocale = 'en'): string {
  return COPY.en[key];
}
