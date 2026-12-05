/** Small form validators shared by the app and server. Each returns an error message or null. */

export function validateEmail(email: string): string | null {
  if (!email.trim()) return 'Enter your email.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return 'Enter a valid email address.';
  return null;
}

export function validatePassword(password: string): string | null {
  if (password.length < 8) return 'Use at least 8 characters.';
  return null;
}

export function validateRequired(value: string, label: string, min = 1, max = 200): string | null {
  const v = value.trim();
  if (v.length === 0) return `Enter ${label}.`;
  if (v.length < min) return `${capitalize(label)} needs at least ${min} characters.`;
  if (v.length > max) return `${capitalize(label)} must be ${max} characters or fewer.`;
  return null;
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
