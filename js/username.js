// Shared, side-effect-free username helpers.
export const normalizeUsername = value => String(value ?? '').trim().toLowerCase();
export const cleanUsername = value => String(value ?? '').trim();
export const validUsername = value => /^[A-Za-z0-9_]{3,20}$/.test(cleanUsername(value));
