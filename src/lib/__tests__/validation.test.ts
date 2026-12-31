import { describe, expect, it } from 'vitest';
import {
  isValidEmail,
  isValidIndianPhone,
  isValidOtp,
  isValidUtr,
  isValidVehicleNumber,
  normalizeIndianPhone,
} from '@/lib/validation';

describe('validation helpers', () => {
  it('validates and normalizes Indian mobile numbers', () => {
    expect(isValidIndianPhone('9876543210')).toBe(true);
    expect(isValidIndianPhone('+91 98765 43210')).toBe(true);
    expect(isValidIndianPhone('5123456789')).toBe(false);
    expect(isValidIndianPhone('98765')).toBe(false);
    expect(normalizeIndianPhone('+91 98765-43210')).toBe('9876543210');
  });

  it('validates UTR numbers', () => {
    expect(isValidUtr('432198765432')).toBe(true);
    expect(isValidUtr('UPI123456')).toBe(true);
    expect(isValidUtr('123')).toBe(false);
  });

  it('validates 4-digit delivery OTPs', () => {
    expect(isValidOtp('0429')).toBe(true);
    expect(isValidOtp('123')).toBe(false);
    expect(isValidOtp('12ab')).toBe(false);
  });

  it('validates vehicle numbers and emails', () => {
    expect(isValidVehicleNumber('AP31AB1234')).toBe(true);
    expect(isValidVehicleNumber('AP 31')).toBe(false);
    expect(isValidEmail('user@example.com')).toBe(true);
    expect(isValidEmail('invalid')).toBe(false);
  });
});
