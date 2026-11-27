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
    expect(first.runs).toBe(6);
    expect(first.ledgerRows).toBe(8);
    expect(first.conversions).toBe(2);
    expect(first.mediaAssets).toBe(2);
    expect(first.balances).toEqual({ admin: 100, user: 25 });
    expect(await UserModel.countDocuments()).toBe(2);
    expect(await ContentModel.countDocuments()).toBe(12);
    expect(await AiRunModel.countDocuments()).toBe(6);
    expect(await TokenTransactionModel.countDocuments()).toBe(8);
    expect(await ContractConversionModel.countDocuments()).toBe(2);
    expect(await MediaAssetModel.countDocuments()).toBe(2);

    const admin = await UserModel.findOne({ email: first.adminEmail });
    expect(admin?.role).toBe('admin');
    expect(admin?.tokenBalance).toBe(100);

    const user = await UserModel.findOne({ email: first.userEmail });
    expect(user?.role).toBe('user');
    expect(user?.tokenBalance).toBe(25);

    const tags = new Set((await ContentModel.find().lean()).flatMap((item) => item.tags));
    expect(tags).toEqual(new Set(['modules', 'product', 'engineering', 'research']));

    const second = await seedDatabase({ connect: false, log: false });
    expect(second.contentItems).toBe(12);
    expect(await UserModel.countDocuments()).toBe(2);
    expect(await ContentModel.countDocuments()).toBe(12);
    expect(await AiRunModel.countDocuments()).toBe(6);
    expect(await TokenTransactionModel.countDocuments()).toBe(8);
    expect(await ContractConversionModel.countDocuments()).toBe(2);
    expect(await MediaAssetModel.countDocuments()).toBe(2);
  });

  it('proves every seeded balance with the ledger, with zero reconcile drift', async () => {
    await seedDatabase({ connect: false, log: false });

    const report = await reconcile();
    expect(report.ok).toBe(true);
    expect(report.usersChecked).toBe(2);
    expect(report.drift).toEqual([]);

    const runs = await AiRunModel.find().sort({ createdAt: 1 }).lean();
    expect(runs.filter((run) => run.status === 'SUCCEEDED')).toHaveLength(4);
    expect(runs.filter((run) => run.status === 'FALLBACK')).toHaveLength(1);
    expect(runs.filter((run) => run.status === 'TIMEOUT')).toHaveLength(1);

    const conversions = await ContractConversionModel.find().lean();
    expect(conversions.map((conversion) => conversion.status).sort()).toEqual(['CONFIRMED', 'PENDING']);

    const media = await MediaAssetModel.find().lean();
    expect(media.map((asset) => asset.status).sort()).toEqual(['LONG_TERM', 'SHORT_TERM']);
  });

  it('gives every seeded content item a body long enough to summarise', async () => {
    await seedDatabase({ connect: false, log: false });
    const items = await ContentModel.find().lean();

    expect(items.every((item) => item.body.length >= 200)).toBe(true);
    expect(items.every((item) => item.tags.length >= 1)).toBe(true);
    expect(items.every((item) => item.createdBy)).toBe(true);
  });
});
