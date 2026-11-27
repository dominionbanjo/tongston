/**
 * Idempotent seed for the demo state (spec appendix C, foundation slice):
 * two users with known balances and twelve content items across four tags.
 * Later stages extend this with runs, ledger rows, conversions and media.
 *
 * Run with: npm run seed
 */
import { connectDb, disconnectDb, ensureIndexes } from '../src/core/db';
import { env } from '../src/core/config';
import { logger } from '../src/core/logger';
import { hashPassword } from '../src/core/auth/tokens';
import { UserModel } from '../src/modules/users/model';
import { ContentModel } from '../src/modules/content/model';
import { AiRunModel } from '../src/modules/ai/model';
import { ContractConversionModel, TokenTransactionModel } from '../src/modules/tokens/model';
import { MediaAssetModel } from '../src/modules/media/model';
import { mockMediaRoot } from '../src/modules/media/providers/mock';
import { Types } from 'mongoose';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

type SeedContent = { title: string; body: string; tags: string[] };

const CONTENT: SeedContent[] = [
  {
    title: 'T-World module overview',
    body: 'T-World is a modular content service. Each module owns one job: content, AI summarisation, tokens, media and the web3 proof of ownership. Modules talk through typed service functions, never through each other databases. This overview is the entry point a new engineer should read first, because it explains where a feature belongs before any code is written. The goal is a small system that behaves like production rather than a large system that only demos well.',
    tags: ['modules', 'product'],
  },
  {
    title: 'Why the ledger is append only',
    body: 'A balance you cannot prove is a balance you cannot trust. Every movement of tokens writes an immutable row with the balance after the movement, the reason, and an idempotency key. The user document keeps a cached balance for fast reads, and a reconcile job recomputes it from the ledger. If the two ever disagree, the ledger wins and the drift is reported instead of silently corrected. This makes audits boring, which is exactly what an audit should be.',
    tags: ['engineering', 'product'],
  },
  {
    title: 'Designing the AI fallback',
    body: 'The summarisation endpoint promises an answer even when the provider misbehaves. A ten second timeout aborts the call, an extractive summary is built from the opening of the content, and the run is stored with a TIMEOUT status and zero tokens awarded. The response carries a degraded flag so the interface can explain why no tokens arrived. A provider rejection with a client error is different: retrying the same prompt will not help, so that run is FAILED and the API returns a 502.',
    tags: ['engineering', 'research'],
  },
  {
    title: 'Token rates and conversion maths',
    body: 'Rates live in configuration, not in the database. One mock USDT is one hundred tokens and one mock ETH is twenty thousand tokens. Amounts are computed in integer minor units and formatted as decimal strings, so a balance never drifts through floating point rounding. The minimum conversion is one hundred tokens. Below that the request is refused with a validation error rather than creating dust rows in the ledger.',
    tags: ['product', 'engineering'],
  },
  {
    title: 'Cloudinary to S3 storage flow',
    body: 'Uploads land in short term storage first. A promote call copies the object to long term storage, hashing the bytes as they pass and comparing the digest with the one recorded at upload. Only then does the asset reference move from the short term provider to the long term provider and the purge date is set. The storage interface has upload, copy, remove, signedUrl and exists, so the mock driver, Cloudinary and S3 are interchangeable.',
    tags: ['engineering', 'research'],
  },
  {
    title: 'Content search with the Mongo text index',
    body: 'Search uses a compound text index over the title and the body, with the title weighted five times higher than the body. The service composes the query filter from three pieces: live rows only, an optional exact tag, and the optional search text. Sorting always ends with the raw document id as a tiebreaker so two pages of results never repeat or skip a row. A total count is returned beside every page so the interface can show real pagination.',
    tags: ['engineering', 'modules'],
  },
  {
    title: 'Role model for a small admin tool',
    body: 'Two roles are enough for this build. An admin creates content, deletes content, promotes media and can inspect any user ledger. A normal user reads content, runs summaries, converts their own tokens and uploads media. The role is read from the database on every request instead of being trusted from the token, so revoking an admin applies on their next click, not thirty minutes later. Ownership is checked in the service as a second line of defence.',
    tags: ['product', 'modules'],
  },
  {
    title: 'Request tracing across the stack',
    body: 'Every request gets an id. The id is written to the response header, included in the response envelope and attached to each structured log line. The same id is sent from the browser on the next call so a reviewer can follow one click through authentication, validation, the service call and the database. Logs redact the authorization header and any password field, because a trace is useful only if it is safe to keep.',
    tags: ['engineering', 'modules'],
  },
  {
    title: 'Transactions require a replica set',
    body: 'MongoDB refuses sessions and transactions on a standalone server. Local development therefore starts Mongo as a single node replica set named rs0, with an init step that waits for the primary before the API boots. CI uses an in-memory server with the same topology. If the API is pointed at a standalone instance it fails fast with a readable message rather than pretending a movement of tokens was safe.',
    tags: ['engineering', 'research'],
  },
  {
    title: 'Product notes for the reviewer demo',
    body: 'The demo follows one path: sign in as the admin, create content with two tags, search for it by tag and text, run a short formal summary and watch the balance rise by five tokens, then force a timeout and read the degraded note. The wallet shows the ledger rows behind every number. The last stop is the API documentation, so the reviewer can try a call without opening a terminal.',
    tags: ['product', 'research'],
  },
  {
    title: 'Testing strategy for money like values',
    body: 'Unit tests cover rates and formatting. Integration tests run the real Express app against a real database, because a mocked database would not catch a wrong index or a missing filter. The riskiest cases get named tests: a duplicate award, two parallel conversions of the full balance, a provider timeout, a checksum mismatch on promote, and a second withdrawal that must return the original hash. If those pass, the rest of the system is usually honest.',
    tags: ['engineering', 'research'],
  },
  {
    title: 'Known limitations and next steps',
    body: 'The chain is simulated, there is no custody and no gas estimation. Multi tenancy is out of scope, as are email verification and password reset. Media scanning and a CDN are left behind the storage interface. These are deliberate cuts, written down so a reviewer can judge the trade rather than guess at it. The next step after the assessment would be a real provider adapter behind the same interface and a retention job with metrics.',
    tags: ['product', 'modules'],
  },
];

export type SeedSummary = {
  adminEmail: string;
  userEmail: string;
  contentItems: number;
  runs: number;
  ledgerRows: number;
  conversions: number;
  mediaAssets: number;
  balances: { admin: number; user: number };
};

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

function ago(days: number, hours = 0): Date {
  return new Date(Date.now() - days * DAY - hours * HOUR);
}

function mockHash(seed: string): string {
  // Deterministic demo hash, same shape as a real 32 byte transaction hash.
  const base = Buffer.from(seed).toString('hex').padEnd(64, '0');
  return `0x${base.slice(0, 64)}`;
}

async function writeMockSamples(assets: Array<{ key: string; bucket: string; body: Buffer }>): Promise<void> {
  if (env.STORAGE_DRIVER !== 'mock') return;
  for (const sample of assets) {
    const target = path.join(mockMediaRoot(), sample.bucket, ...sample.key.split('/'));
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, sample.body).catch(() => undefined);
  }
}

export async function seedDatabase(options: { connect?: boolean; log?: boolean } = {}): Promise<SeedSummary> {
  const { connect = true, log = true } = options;
  if (connect) {
    await connectDb();
  }
  const indexCounts = await ensureIndexes();
  logger.info({ indexCounts }, 'indexes ready');

  // Clear the demo domain so the seed can run against a dirty database.
  await Promise.all([
    ContentModel.deleteMany({}),
    AiRunModel.deleteMany({}),
    TokenTransactionModel.deleteMany({}),
    ContractConversionModel.deleteMany({}),
    MediaAssetModel.deleteMany({}),
  ]);

  const [adminPasswordHash, userPasswordHash] = await Promise.all([
    hashPassword(env.DEMO_ADMIN_PASSWORD),
    hashPassword(env.DEMO_USER_PASSWORD),
  ]);

  const admin = await UserModel.findOneAndUpdate(
    { email: env.DEMO_ADMIN_EMAIL.toLowerCase() },
    {
      $set: {
        name: env.DEMO_ADMIN_NAME,
        role: 'admin',
        passwordHash: adminPasswordHash,
        tokenBalance: 100,
        refreshTokenHash: null,
      },
    },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  );

  const user = await UserModel.findOneAndUpdate(
    { email: env.DEMO_USER_EMAIL.toLowerCase() },
    {
      $set: {
        name: env.DEMO_USER_NAME,
        role: 'user',
        passwordHash: userPasswordHash,
        tokenBalance: 25,
        refreshTokenHash: null,
      },
    },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  );

  const inserted = await ContentModel.insertMany(
    CONTENT.map((item) => ({
      ...item,
      createdBy: admin._id,
    })),
  );
  const contentIds = inserted.map((item) => item._id);
  const contentAt = (index: number) => CONTENT[index % CONTENT.length]!;

  // --- Runs: four successes, one fallback, one timeout over three days -----
  const runTimes = [ago(3, 2), ago(2, 6), ago(2, 1), ago(1, 3), ago(1, 8), ago(0, 2)];
  const runPlan: Array<{
    userId: Types.ObjectId;
    status: 'SUCCEEDED' | 'FALLBACK' | 'TIMEOUT';
    contentIndex: number;
    tone: string;
    length: string;
    tokensAwarded: number;
    latencyMs: number;
    errorCode: string | null;
  }> = [
    { userId: admin._id, status: 'SUCCEEDED', contentIndex: 0, tone: 'formal', length: 'short', tokensAwarded: 5, latencyMs: 312, errorCode: null },
    { userId: admin._id, status: 'SUCCEEDED', contentIndex: 1, tone: 'neutral', length: 'medium', tokensAwarded: 5, latencyMs: 428, errorCode: null },
    { userId: admin._id, status: 'SUCCEEDED', contentIndex: 2, tone: 'casual', length: 'short', tokensAwarded: 5, latencyMs: 289, errorCode: null },
    { userId: admin._id, status: 'SUCCEEDED', contentIndex: 4, tone: 'persuasive', length: 'long', tokensAwarded: 5, latencyMs: 501, errorCode: null },
    { userId: user._id, status: 'FALLBACK', contentIndex: 5, tone: 'neutral', length: 'short', tokensAwarded: 0, latencyMs: 1840, errorCode: 'AI_PROVIDER_ERROR' },
    { userId: user._id, status: 'TIMEOUT', contentIndex: 8, tone: 'formal', length: 'short', tokensAwarded: 0, latencyMs: env.AI_TIMEOUT_MS, errorCode: 'AI_TIMEOUT' },
  ];

  const runIds = runTimes.map(() => new Types.ObjectId());
  const runs = runPlan.map((plan, index) => {
    const content = contentAt(plan.contentIndex);
    const degraded = plan.status !== 'SUCCEEDED';
    return {
      _id: runIds[index]!,
      contentId: contentIds[plan.contentIndex % contentIds.length],
      userId: plan.userId,
      promptVersion: 'summarize.v1',
      tone: plan.tone,
      length: plan.length,
      provider: 'mock',
      model: degraded ? 'extractive-fallback' : 'mock-summarizer-v1',
      status: plan.status,
      output: degraded ? content.body.replace(/\s+/g, ' ').slice(0, 260) : content.body.replace(/\s+/g, ' ').slice(0, 320),
      latencyMs: plan.latencyMs,
      tokensAwarded: plan.tokensAwarded,
      awardedAt: plan.tokensAwarded > 0 ? runTimes[index] : null,
      errorCode: plan.errorCode,
      createdAt: runTimes[index],
      updatedAt: runTimes[index],
    };
  });
  await AiRunModel.collection.insertMany(runs);

  // --- Ledger: balances are proven by the rows, not just written on users --
  const conversionUsdtId = new Types.ObjectId();
  const conversionEthId = new Types.ObjectId();
  const conversionUsdtKey = 'convert:seed:admin-usdt';
  const conversionEthKey = 'convert:seed:user-eth';
  const conversionAt = ago(0, 3);

  const ledgerRows = [
    {
      userId: admin._id,
      type: 'EARN',
      source: 'MANUAL',
      amount: 180,
      unit: 'TOKEN',
      balanceAfter: 180,
      referenceId: null,
      idempotencyKey: 'seed:manual:admin',
      metadata: { reason: 'Seeded opening balance' },
      createdAt: ago(3, 8),
      updatedAt: ago(3, 8),
    },
    ...[0, 1, 2, 3].map((index) => ({
      userId: admin._id,
      type: 'EARN',
      source: 'AI_USAGE',
      amount: 5,
      unit: 'TOKEN',
      balanceAfter: 185 + index * 5,
      referenceId: String(runs[index]!._id),
      idempotencyKey: `ai:${String(runs[index]!._id)}`,
      metadata: { tone: runPlan[index]!.tone, length: runPlan[index]!.length, promptVersion: 'summarize.v1' },
      createdAt: runTimes[index],
      updatedAt: runTimes[index],
    })),
    {
      userId: admin._id,
      type: 'CONVERT',
      source: 'SYSTEM',
      amount: -100,
      unit: 'TOKEN',
      balanceAfter: 100,
      referenceId: String(conversionUsdtId),
      idempotencyKey: conversionUsdtKey,
      metadata: { toAsset: 'MOCK_USDT', exchangeRate: 100 },
      createdAt: conversionAt,
      updatedAt: conversionAt,
    },
    {
      userId: user._id,
      type: 'EARN',
      source: 'MANUAL',
      amount: 125,
      unit: 'TOKEN',
      balanceAfter: 125,
      referenceId: null,
      idempotencyKey: 'seed:manual:user',
      metadata: { reason: 'Seeded opening balance' },
      createdAt: ago(3, 7),
      updatedAt: ago(3, 7),
    },
    {
      userId: user._id,
      type: 'CONVERT',
      source: 'SYSTEM',
      amount: -100,
      unit: 'TOKEN',
      balanceAfter: 25,
      referenceId: String(conversionEthId),
      idempotencyKey: conversionEthKey,
      metadata: { toAsset: 'MOCK_ETH', exchangeRate: 20000 },
      createdAt: ago(0, 1),
      updatedAt: ago(0, 1),
    },
  ];
  await TokenTransactionModel.collection.insertMany(ledgerRows);

  const conversions = [
    {
      _id: conversionUsdtId,
      userId: admin._id,
      fromToken: 'TWORLD',
      toAsset: 'MOCK_USDT',
      tokensSpent: 100,
      exchangeRate: 100,
      convertedAmount: '1.00',
      txHashMock: mockHash('seed-admin-usdt'),
      status: 'CONFIRMED',
      idempotencyKey: conversionUsdtKey,
      createdAt: conversionAt,
      updatedAt: conversionAt,
    },
    {
      _id: conversionEthId,
      userId: user._id,
      fromToken: 'TWORLD',
      toAsset: 'MOCK_ETH',
      tokensSpent: 100,
      exchangeRate: 20000,
      convertedAmount: '0.005000',
      txHashMock: mockHash('seed-user-eth'),
      status: 'PENDING',
      idempotencyKey: conversionEthKey,
      createdAt: ago(0, 1),
      updatedAt: ago(0, 1),
    },
  ];
  await ContractConversionModel.collection.insertMany(conversions);

  // --- Media: one short term, one promoted long term -----------------------
  const pngBytes = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  );
  const pdfBytes = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
  const shortKey = `short-term/${String(admin._id)}/demo-asset/demo-short.png`;
  const longSourceKey = `short-term/${String(admin._id)}/demo-asset/demo-long.pdf`;
  const longKey = `media/${String(admin._id)}/demo-asset/demo-long.pdf`;
  const checksum = (bytes: Buffer) => crypto.createHash('sha256').update(bytes).digest('hex');

  const media = [
    {
      ownerId: admin._id,
      contentId: contentIds[0],
      provider: 'CLOUDINARY',
      publicId: shortKey,
      url: `${env.PUBLIC_BASE_URL.replace(/\/$/, '')}/mock-media/mock-cloudinary/${shortKey}`,
      mime: 'image/png',
      bytes: pngBytes.byteLength,
      checksumSha256: checksum(pngBytes),
      status: 'SHORT_TERM',
      sourceProvider: 'CLOUDINARY',
      sourcePublicId: shortKey,
      createdAt: ago(1, 4),
      updatedAt: ago(1, 4),
    },
    {
      ownerId: admin._id,
      contentId: contentIds[1],
      provider: 'MOCK_S3',
      publicId: longKey,
      url: `${env.PUBLIC_BASE_URL.replace(/\/$/, '')}/mock-media/mock-s3/${longKey}`,
      mime: 'application/pdf',
      bytes: pdfBytes.byteLength,
      checksumSha256: checksum(pdfBytes),
      status: 'LONG_TERM',
      promotedAt: ago(1, 2),
      purgeAfter: new Date(Date.now() + 6 * DAY),
      sourceProvider: 'CLOUDINARY',
      sourcePublicId: longSourceKey,
      createdAt: ago(2, 4),
      updatedAt: ago(1, 2),
    },
  ];
  await MediaAssetModel.collection.insertMany(media);

  await writeMockSamples([
    { key: shortKey, bucket: 'mock-cloudinary', body: pngBytes },
    { key: longKey, bucket: 'mock-s3', body: pdfBytes },
    { key: longSourceKey, bucket: 'mock-cloudinary', body: pdfBytes },
  ]);

  logger.info(
    {
      admin: { email: admin.email, role: admin.role, tokenBalance: admin.tokenBalance },
      user: { email: user.email, role: user.role, tokenBalance: user.tokenBalance },
      contentItems: inserted.length,
      runs: runs.length,
      ledgerRows: ledgerRows.length,
      conversions: conversions.length,
      mediaAssets: media.length,
    },
    'seed complete',
  );

  if (log) {
    console.log('');
    console.log('Seed complete');
    console.log(`  admin: ${admin.email} (${env.DEMO_ADMIN_PASSWORD}) balance ${admin.tokenBalance}`);
    console.log(`  user:  ${user.email} (${env.DEMO_USER_PASSWORD}) balance ${user.tokenBalance}`);
    console.log(`  content items: ${inserted.length}`);
    console.log(`  ai runs: ${runs.length}, ledger rows: ${ledgerRows.length}`);
    console.log(`  conversions: ${conversions.length}, media assets: ${media.length}`);
    console.log('');
  }

  return {
    adminEmail: admin.email,
    userEmail: user.email,
    contentItems: inserted.length,
    runs: runs.length,
    ledgerRows: ledgerRows.length,
    conversions: conversions.length,
    mediaAssets: media.length,
    balances: { admin: admin.tokenBalance, user: user.tokenBalance },
  };
}

if (require.main === module) {
  seedDatabase()
    .then(() => disconnectDb())
    .then(() => process.exit(0))
    .catch(async (error) => {
      logger.error({ err: error }, 'seed failed');
      console.error(error);
      await disconnectDb().catch(() => undefined);
      process.exit(1);
    });
}
