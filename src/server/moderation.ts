// Minimal display filter for M1/M2. The full pipeline (normalization, regional
// blocklists, strikes, admin panel) is milestone M6 — see GDD §8.

const LINK = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|id|net|org|co|me|ly|gg|xyz|link)\b)/i;
const PHONE = /(\+?62|0)8\d[\d\s-]{6,}/;
const SOLICIT = /(cek bio|dm aku|link di bio|wa\.me|whatsapp|telegram)/i;
const BLOCK = ['anjing', 'bangsat', 'kontol', 'memek', 'babi lu', 'goblok', 'tolol', 'ngentot', 'jancok'];

const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/4/g, 'a').replace(/1/g, 'i').replace(/3/g, 'e').replace(/0/g, 'o').replace(/@/g, 'a').replace(/\$/g, 's')
    .replace(/(.)\1+/g, '$1')
    .replace(/[\s._-]+/g, '');

export const MAX_LEN = 60;

/** Returns the text to display, or null when it must not be shown. */
export function moderateForDisplay(text: string): string | null {
  const t = text.trim();
  if (!t) return null;
  if (LINK.test(t) || PHONE.test(t) || SOLICIT.test(t)) return null;
  const n = normalize(t);
  if (BLOCK.some((w) => n.includes(w.replace(/\s+/g, '')))) return null;
  return t.length > MAX_LEN ? t.slice(0, MAX_LEN - 1) + '…' : t;
}

/** Usernames are shown on screen too. */
export function displayName(name: string): string {
  return moderateForDisplay(name) === null ? `warga${Math.abs(hashCode(name)) % 10000}` : name;
}

function hashCode(s: string) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0;
  return h;
}
