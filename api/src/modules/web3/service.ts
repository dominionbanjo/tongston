import crypto from 'node:crypto';
import { verifyMessage } from 'ethers';
import type { AuthenticatedUser } from '../../core/auth/types';
import { env } from '../../core/config';
import { AppError } from '../../core/errors';
import { UserModel } from '../users/model';
import { Web3NonceModel } from './model';
import type { VerifySignatureInput } from './schemas';

export type NonceDto = {
  nonce: string;
  message: string;
  expiresAt: string;
};

/**
 * Issues a single-use nonce and the exact message the caller must sign. The
 * message is stored server side, so a signature over a different message cannot
 * be replayed against this nonce.
 */
export async function issueNonce(user: AuthenticatedUser): Promise<NonceDto> {
  const nonce = crypto.randomBytes(16).toString('hex');
  const expiresAt = new Date(Date.now() + env.WEB3_NONCE_TTL_MS);
  const message = [
    'T-World ownership proof',
    `Account: ${user.email}`,
    `Nonce: ${nonce}`,
    `Expires: ${expiresAt.toISOString()}`,
  ].join('\n');

  const stored = await Web3NonceModel.create({
    userId: user.id,
    nonce,
    message,
    expiresAt,
  });

  return {
    nonce,
    message,
    expiresAt: stored.expiresAt.toISOString(),
  };
}

export type VerifySignatureDto = {
  verified: true;
  address: string;
  boundTo: string;
  verifiedAt: string;
};

/**
 * Basic signed-message verification: recover the signer with ethers, compare
 * it with the supplied address, then atomically consume the nonce. The consume
 * is the replay guard, so two parallel verifications cannot both succeed.
 */
export async function verifySignature(
  user: AuthenticatedUser,
  input: VerifySignatureInput,
): Promise<VerifySignatureDto> {
  const record = await Web3NonceModel.findOne({ nonce: input.nonce, userId: user.id });
  if (!record) {
    throw new AppError('VALIDATION_ERROR', 'This nonce is unknown. Request a new one.', [
      { path: 'nonce', message: 'Unknown nonce.' },
    ]);
  }

  if (record.usedAt) {
    throw new AppError('NONCE_USED', 'This nonce was already used.', [
      { path: 'nonce', message: 'Request a new nonce and sign the new message.' },
    ]);
  }

  if (record.expiresAt.getTime() <= Date.now()) {
    throw new AppError('VALIDATION_ERROR', 'This nonce has expired. Request a new one.', [
      { path: 'nonce', message: 'Nonce expired.' },
    ]);
  }

  if (input.message !== record.message) {
    throw new AppError('VALIDATION_ERROR', 'The signed message does not match the issued message.', [
      { path: 'message', message: 'Sign the exact message returned by GET /web3/nonce.' },
    ]);
  }

  let recovered: string;
  try {
    recovered = verifyMessage(input.message, input.signature);
  } catch {
    throw new AppError('VALIDATION_ERROR', 'The signature could not be verified.', [
      { path: 'signature', message: 'Use a valid secp256k1 personal_sign signature.' },
    ]);
  }

  if (recovered.toLowerCase() !== input.address.toLowerCase()) {
    throw new AppError('VALIDATION_ERROR', 'The signature does not match the supplied address.', [
      { path: 'address', message: `Recovered ${recovered}.` },
    ]);
  }

  const address = recovered.toLowerCase();
  const claimed = await Web3NonceModel.findOneAndUpdate(
    { _id: record._id, usedAt: null },
    { $set: { usedAt: new Date(), address } },
    { new: true },
  );

  if (!claimed) {
    throw new AppError('NONCE_USED', 'This nonce was already used.', [
      { path: 'nonce', message: 'Request a new nonce and sign the new message.' },
    ]);
  }

  const verifiedAt = new Date();
  await UserModel.updateOne(
    { _id: user.id },
    { $set: { web3Address: address, web3VerifiedAt: verifiedAt } },
  );

  return {
    verified: true,
    address,
    boundTo: user.id,
    verifiedAt: verifiedAt.toISOString(),
  };
}
