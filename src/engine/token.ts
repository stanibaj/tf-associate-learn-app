const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
const TOKEN_RE = /^tfx-[a-z0-9]{5}$/;

/** tfx- plus 5 random characters from a-z0-9: valid in container names, GCP labels and bucket names. */
export function newToken(): string {
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  // 256 % 36 bias is negligible for a practice token.
  return 'tfx-' + Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
}

export function isValidToken(token: string): boolean {
  return TOKEN_RE.test(token);
}

export function applyToken(text: string, token: string): string {
  return text.split('{{token}}').join(token);
}
