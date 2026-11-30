import jwt from 'jsonwebtoken';
import { env } from '../config';
import { AppError } from '../errors';

const CERT_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

type CertificateCache = { certificates: Record<string, string>; expiresAt: number };
let cache: CertificateCache | null = null;

async function firebaseCertificates(): Promise<Record<string, string>> {
  if (cache && cache.expiresAt > Date.now()) return cache.certificates;

  const response = await fetch(CERT_URL);
  if (!response.ok) {
    throw new AppError('INTERNAL_ERROR', 'Firebase public keys could not be fetched.', [], 503);
  }
  const certificates = (await response.json()) as Record<string, string>;
  cache = { certificates, expiresAt: Date.now() + 60 * 60 * 1000 };
  return certificates;
}

export type FirebaseIdentity = {
  subject: string;
  email: string;
  name?: string;
};

/**
 * Verifies a Firebase ID token with Google's published RS256 certificates and
 * the project audience. This keeps the API independent of the Firebase Admin
 * SDK while still syncing a verified identity into MongoDB.
 */
export async function verifyFirebaseIdToken(idToken: string): Promise<FirebaseIdentity> {
  if (!env.FIREBASE_PROJECT_ID) {
    throw new AppError(
      'INTERNAL_ERROR',
      'Firebase authentication is not configured. Set FIREBASE_PROJECT_ID to enable it.',
      [],
      503,
    );
  }

  const decoded = jwt.decode(idToken, { complete: true });
  if (!decoded || typeof decoded === 'string' || !decoded.header.kid) {
    throw AppError.unauthenticated('The Firebase ID token is malformed.');
  }

  const certificates = await firebaseCertificates();
  const certificate = certificates[decoded.header.kid];
  if (!certificate) {
    throw AppError.unauthenticated('The Firebase ID token was signed with an unknown key.');
  }

  let payload: jwt.JwtPayload;
  try {
    payload = jwt.verify(idToken, certificate, {
      algorithms: ['RS256'],
      audience: env.FIREBASE_PROJECT_ID,
      issuer: `https://securetoken.google.com/${env.FIREBASE_PROJECT_ID}`,
    }) as jwt.JwtPayload;
  } catch {
    throw AppError.unauthenticated('The Firebase ID token is invalid or expired.');
  }

  if (!payload.sub || typeof payload.email !== 'string' || !payload.email) {
    throw AppError.unauthenticated('The Firebase account has no verified email address.');
  }

  return {
    subject: payload.sub,
    email: payload.email.toLowerCase(),
    name: typeof payload.name === 'string' ? payload.name : undefined,
  };
}
