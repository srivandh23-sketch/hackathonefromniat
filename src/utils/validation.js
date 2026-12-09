/**
 * Input sanitization, coordinate validation, and privacy-leakage guards.
 */

const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_PATTERN = /(?:\+?\d[\d\s-]{7,}\d)/;

/**
 * Strips angle brackets and ASCII control characters, then trims whitespace.
 * @param {unknown} value
 * @returns {string}
 */
export function sanitizeText(value) {
  return String(value == null ? '' : value)
    .replace(/[<>]/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim();
}

/**
 * Escapes HTML special characters before template literal interpolation.
 * @param {unknown} value
 * @returns {string}
 */
export function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Validates and rounds a positive integer inside inclusive [min, max].
 * @param {unknown} value
 * @param {number} [min=1]
 * @param {number} [max=1000]
 * @returns {number|null}
 */
export function clampPositiveInt(value, min = 1, max = 1000) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return null;
  if (n < min || n > max) return null;
  return n;
}

/**
 * Validates geographic latitude and longitude bounds.
 * @param {unknown} lat
 * @param {unknown} lng
 * @returns {boolean}
 */
export function isValidLatLng(lat, lng) {
  const la = Number(lat);
  const lo = Number(lng);
  return Number.isFinite(la) && Number.isFinite(lo) && la >= -90 && la <= 90 && lo >= -180 && lo <= 180;
}

/**
 * Detects potential phone numbers or email addresses in public text fields
 * so personal contact data is never accidentally published.
 * @param {unknown} value
 * @returns {boolean}
 */
export function containsPrivateContactInfo(value) {
  const text = String(value || '');
  return EMAIL_PATTERN.test(text) || PHONE_PATTERN.test(text);
}
