import { z } from 'zod';
import { mediaId } from './schemas';

/** Amounts are always whole numbers in the smallest unit: cents for KES and USD. Never a decimal, so never a rounding error. */
export const CURRENCIES = {
  KES: { label: 'Kenyan shilling', places: 2 },
  USD: { label: 'US dollar', places: 2 },
} as const;
export type Currency = keyof typeof CURRENCIES;
export const CURRENCY_IDS = ['KES', 'USD'] as const;
export const money = (minor: number, c: string) =>
  new Intl.NumberFormat('en-KE', { style: 'currency', currency: c, currencyDisplay: 'code' }).format(minor / 100);

/** What each way to pay can and cannot do. Written from the providers' own documents, checked on 2 January 2027. */
export const PAY_PROVIDERS = {
  paystack: {
    label: 'Card or Airtel Money',
    company: 'Paystack',
    currencies: ['KES', 'USD'],
    renews: true,
    refunds: true,
    about:
      'Visa, Mastercard and Airtel Money, on Paystack’s own secure page. Apple Pay appears there on Apple devices if Paystack offers it in your country.',
    limits: 'Only cards can renew by themselves. Same Set never sees your card number.',
  },
  mpesa: {
    label: 'M-Pesa',
    company: 'Safaricom',
    currencies: ['KES'],
    renews: false,
    refunds: false,
    about: 'A prompt appears on your phone. Enter your M-Pesa PIN there, never in Same Set.',
    limits:
      'Whole shillings only. It cannot renew by itself, so we remind you instead. Refunds are sent by our finance team.',
  },
  paypal: {
    label: 'PayPal',
    company: 'PayPal',
    currencies: ['USD'],
    renews: false,
    refunds: true,
    about: 'You approve the payment on PayPal’s own page.',
    limits: 'PayPal does not handle Kenyan shillings. Memberships do not renew by themselves.',
  },
} as const;
export type PayProvider = keyof typeof PAY_PROVIDERS;
export const PAY_PROVIDER_IDS = Object.keys(PAY_PROVIDERS) as [PayProvider, ...PayProvider[]];

export const OFFER_KINDS = ['membership', 'artist_plan', 'course', 'asset_pack', 'event_entry'] as const;
export const PAYMENT_STATES = ['created', 'pending', 'succeeded', 'failed', 'expired'] as const;
export type PaymentState = (typeof PAYMENT_STATES)[number];
/** A payment can only move forward. Once succeeded or failed it never changes; refunds are records of their own. */
export const canMove = (from: PaymentState, to: PaymentState) =>
  ({
    created: ['pending', 'succeeded', 'failed', 'expired'],
    pending: ['succeeded', 'failed', 'expired'],
    expired: ['succeeded'], // the provider may confirm late, and the money is real
    succeeded: [],
    failed: [],
  })[from].includes(to as never);

export function addPeriod(iso: string, interval: 'month' | 'year', n = 1): string {
  const d = new Date(iso),
    day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + (interval === 'year' ? 12 * n : n));
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.toISOString();
}
/** Failed renewals are tried again after 1, 3 and 5 days. Access lasts through those tries. */
export const RENEWAL_RETRY_DAYS = [1, 3, 5] as const;
/** The artist's part of a sale, rounded down, so the two parts always add up to the payment. */
export const artistPart = (amount: number, percent: number) => Math.floor((amount * percent) / 100);

const id = z.string().regex(/^[A-Za-z0-9_-]{1,120}$/);
export const kenyanPhone = z
  .string()
  .trim()
  .transform((x) => x.replace(/[\s+()-]/g, '').replace(/^0(?=[17]\d{8}$)/, '254'))
  .pipe(z.string().regex(/^254[17]\d{8}$/, 'Use a Kenyan mobile number, like 0712 345 678'));
export const checkoutSchema = z.object({
  offerId: id,
  provider: z.enum(PAY_PROVIDER_IDS),
  phone: z.string().max(20).optional(),
  autoRenew: z.boolean().default(false),
  /** Made by the browser once per checkout, so a double click or a retry can never charge twice. */
  requestId: z.string().regex(/^[A-Za-z0-9-]{16,60}$/),
});
export const payoutMethodSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('mpesa'), name: z.string().trim().min(2).max(120), phone: kenyanPhone }),
  z.object({ kind: z.literal('payoneer'), name: z.string().trim().min(2).max(120), email: z.email().max(200) }),
  z.object({ kind: z.literal('paypal'), name: z.string().trim().min(2).max(120), email: z.email().max(200) }),
]);
export const fileId = mediaId;
