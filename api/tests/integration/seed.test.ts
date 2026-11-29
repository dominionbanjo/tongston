import { UserModel } from '../../src/modules/users/model';
import { ContentModel } from '../../src/modules/content/model';
import { AiRunModel } from '../../src/modules/ai/model';
import { TokenTransactionModel, ContractConversionModel } from '../../src/modules/tokens/model';
import { MediaAssetModel } from '../../src/modules/media/model';
import { reconcile } from '../../src/modules/tokens/service';
import { seedDatabase } from '../../scripts/seed';

describe('seed script', () => {
  it('loads the appendix C foundation state and can run twice without duplicating', async () => {
    const first = await seedDatabase({ connect: false, log: false });

    expect(first.contentItems).toBe(12);
    expect(first.runs).toBe(14);
    expect(first.ledgerRows).toBe(20);
    expect(first.conversions).toBe(5);
    expect(first.mediaAssets).toBe(4);
    expect(first.balances).toEqual({ admin: 4700, user: 1200 });
    expect(await UserModel.countDocuments()).toBe(2);
    expect(await ContentModel.countDocuments()).toBe(12);
    expect(await AiRunModel.countDocuments()).toBe(14);
    expect(await TokenTransactionModel.countDocuments()).toBe(20);
    expect(await ContractConversionModel.countDocuments()).toBe(5);
    expect(await MediaAssetModel.countDocuments()).toBe(4);

    const admin = await UserModel.findOne({ email: first.adminEmail });
    expect(admin?.role).toBe('admin');
    expect(admin?.tokenBalance).toBe(4700);

    const user = await UserModel.findOne({ email: first.userEmail });
    expect(user?.role).toBe('user');
    expect(user?.tokenBalance).toBe(1200);

    const tags = new Set((await ContentModel.find().lean()).flatMap((item) => item.tags));
    expect(tags).toEqual(new Set(['modules', 'product', 'engineering', 'research']));

    const second = await seedDatabase({ connect: false, log: false });
    expect(second.contentItems).toBe(12);
    expect(await UserModel.countDocuments()).toBe(2);
    expect(await ContentModel.countDocuments()).toBe(12);
    expect(await AiRunModel.countDocuments()).toBe(14);
    expect(await TokenTransactionModel.countDocuments()).toBe(20);
    expect(await ContractConversionModel.countDocuments()).toBe(5);
    expect(await MediaAssetModel.countDocuments()).toBe(4);
  });

  it('proves every seeded balance with the ledger, with zero reconcile drift', async () => {
    await seedDatabase({ connect: false, log: false });

    const report = await reconcile();
    expect(report.ok).toBe(true);
    expect(report.usersChecked).toBe(2);
    expect(report.drift).toEqual([]);

    const runs = await AiRunModel.find().sort({ createdAt: 1 }).lean();
    expect(runs.filter((run) => run.status === 'SUCCEEDED')).toHaveLength(10);
    expect(runs.filter((run) => run.status === 'FALLBACK')).toHaveLength(2);
    expect(runs.filter((run) => run.status === 'TIMEOUT')).toHaveLength(2);

    const conversions = await ContractConversionModel.find().lean();
    expect(conversions.map((conversion) => conversion.status).sort()).toEqual([
      'CONFIRMED',
      'CONFIRMED',
      'PENDING',
      'WITHDRAWN',
      'WITHDRAWN',
    ]);

    const media = await MediaAssetModel.find().lean();
    expect(media.map((asset) => asset.status).sort()).toEqual([
      'LONG_TERM',
      'SHORT_TERM',
      'SHORT_TERM',
      'SHORT_TERM',
    ]);

    const withdrawals = await TokenTransactionModel.find({ type: 'WITHDRAW' }).lean();
    expect(withdrawals).toHaveLength(2);
    expect(withdrawals.every((row) => row.unit === 'ASSET')).toBe(true);
  });

  it('gives both demo accounts a readable history and some owned content', async () => {
    const summary = await seedDatabase({ connect: false, log: false });
    const admin = await UserModel.findOne({ email: summary.adminEmail }).lean();
    const user = await UserModel.findOne({ email: summary.userEmail }).lean();

    const adminRows = await TokenTransactionModel.countDocuments({ userId: admin?._id });
    const userRows = await TokenTransactionModel.countDocuments({ userId: user?._id });
    expect(adminRows).toBe(11);
    expect(userRows).toBe(9);

    const adminRuns = await AiRunModel.countDocuments({ userId: admin?._id });
    const userRuns = await AiRunModel.countDocuments({ userId: user?._id });
    expect(adminRuns).toBe(8);
    expect(userRuns).toBe(6);

    const staffContent = await ContentModel.countDocuments({ createdBy: user?._id });
    expect(staffContent).toBeGreaterThan(0);

    const staffMedia = await MediaAssetModel.countDocuments({ ownerId: user?._id });
    expect(staffMedia).toBeGreaterThan(0);

    const staffConversions = await ContractConversionModel.countDocuments({ userId: user?._id });
    expect(staffConversions).toBe(3);
  });

  it('gives every seeded content item a body long enough to summarise', async () => {
    await seedDatabase({ connect: false, log: false });
    const items = await ContentModel.find().lean();

    expect(items.every((item) => item.body.length >= 200)).toBe(true);
    expect(items.every((item) => item.tags.length >= 1)).toBe(true);
    expect(items.every((item) => item.createdBy)).toBe(true);
  });
});
