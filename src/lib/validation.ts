export function isValidIndianPhone(phone: string): boolean {
  const cleaned = phone.replace(/[\s\-+()]/g, '');
  const normalized = cleaned.startsWith('91') && cleaned.length === 12 ? cleaned.slice(2) : cleaned;
  return /^[6-9]\d{9}$/.test(normalized);
}

export function normalizeIndianPhone(phone: string): string {
  const cleaned = phone.replace(/[\s\-+()]/g, '');
  if (cleaned.startsWith('91') && cleaned.length === 12) return cleaned.slice(2);
  return cleaned;
}

export function isValidUtr(utr: string): boolean {
  const trimmed = utr.trim();
  return /^[A-Za-z0-9]{6,40}$/.test(trimmed);
}

export function isValidOtp(otp: string): boolean {
  return /^\d{4}$/.test(otp.trim());
}

export function isValidVehicleNumber(reg: string): boolean {
  const normalized = reg.replace(/\s+/g, '').toUpperCase();
  return normalized.length >= 6 && normalized.length <= 15 && /^[A-Z0-9-]+$/.test(normalized);
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
