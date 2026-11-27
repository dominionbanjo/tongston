import { UserModel } from '../../src/modules/users/model';
import { ContentModel } from '../../src/modules/content/model';
import { seedDatabase } from '../../scripts/seed';

describe('seed script', () => {
  it('loads the appendix C foundation state and can run twice without duplicating', async () => {
    const first = await seedDatabase({ connect: false, log: false });

    expect(first.contentItems).toBe(12);
    expect(first.balances).toEqual({ admin: 100, user: 25 });
    expect(await UserModel.countDocuments()).toBe(2);
    expect(await ContentModel.countDocuments()).toBe(12);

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
  });

  it('gives every seeded content item a body long enough to summarise', async () => {
    await seedDatabase({ connect: false, log: false });
    const items = await ContentModel.find().lean();

    expect(items.every((item) => item.body.length >= 200)).toBe(true);
    expect(items.every((item) => item.tags.length >= 1)).toBe(true);
    expect(items.every((item) => item.createdBy)).toBe(true);
  });
});
