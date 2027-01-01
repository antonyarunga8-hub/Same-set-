/** Authenticity classes are never collapsed: a fan's upload can never look like an artist's signature. */
export const AUTHENTICITY = {
  artist_authenticated: {
    label: 'Artist-authenticated',
    detail: 'Signed by the verified artist from their own account.',
  },
  representative_issued: {
    label: 'Representative-issued',
    detail: 'Issued by a team member the artist authorized. The artist did not sign it personally in Same Set.',
  },
  fan_uploaded: {
    label: 'Fan-uploaded image',
    detail: 'A photo supplied by the fan. Same Set has not authenticated the signature.',
  },
  unverified_historical: {
    label: 'Unverified record',
    detail: 'Recorded by the fan from memory. Attendance and details are self-reported.',
  },
} as const;
export type Authenticity = keyof typeof AUTHENTICITY;

export interface SignedPayload {
  v: 1;
  id: string;
  artistId: string;
  artistName: string;
  signerUid: string;
  authenticity: 'artist_authenticated' | 'representative_issued';
  recipientUid: string;
  eventId: string;
  eventTitle: string;
  eventDate: string;
  editionId: string;
  editionNumber: number;
  method: 'station' | 'remote';
  issuedAt: string;
  signature: [number, number][][];
}

/** Deterministic JSON: sorted keys, no whitespace. Both signer and verifier must hash identical bytes. */
export function canonicalize(v: unknown): string {
  if (v === null || typeof v === 'boolean' || typeof v === 'string') return JSON.stringify(v);
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) throw new Error('Non-finite number');
    return JSON.stringify(v);
  }
  if (Array.isArray(v)) return `[${v.map(canonicalize).join(',')}]`;
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonicalize(o[k])}`)
      .join(',')}}`;
  }
  throw new Error(`Cannot canonicalize ${typeof v}`);
}
