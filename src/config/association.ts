import { CONTACT_EMAIL } from './contact';

export const DEFAULT_ASSOCIATION = {
  firstName: 'Pascal', lastName: 'Lecordier', email: CONTACT_EMAIL,
  address: '11 rue Juliette Récamier', postalCode: '69130', city: 'Écully',
  members: 700, regions: 11,
  membership: 24, subscription: 33, combined: 40, benefactor: 60, couple: 48,
  issue: 12, postage: 5, fullPage: 20, halfPage: 15, quarterPage: 10, review: 15,
};

export type Association = typeof DEFAULT_ASSOCIATION;
export const ASSOCIATION_KEY = 'association:settings';

export function parseAssociation(input: unknown): Association | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const fields = Object.keys(DEFAULT_ASSOCIATION) as (keyof Association)[];
  if (Object.keys(input).length !== fields.length) return null;
  const result = { ...DEFAULT_ASSOCIATION };
  for (const key of fields) {
    const value = (input as Record<string, unknown>)[key];
    if (key === 'firstName' || key === 'lastName' || key === 'address' || key === 'city' || key === 'postalCode' || key === 'email') {
      if (typeof value !== 'string' || !value.trim() || value.length > 160 || /[<>\p{C}\p{Zl}\p{Zp}]/u.test(value)) return null;
      result[key] = value.trim();
    } else {
      if (typeof value !== 'number' || !Number.isFinite(value) || value > 999999) return null;
      if (value < (key === 'postage' ? 0 : 0.01)) return null;
      if (key === 'members' || key === 'regions' ? !Number.isInteger(value) : Number(value.toFixed(2)) !== value) return null;
      result[key] = value;
    }
  }
  if (!/^\d{5}$/.test(result.postalCode) || !/^[\w.+-]+@[\w-]+(?:\.[\w-]+)+$/.test(result.email)) return null;
  return result;
}

export function formatPrice(value: number) {
  return value.toLocaleString('fr-FR', { minimumFractionDigits: Number.isInteger(value) ? 0 : 2 });
}
