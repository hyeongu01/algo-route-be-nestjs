import type { PrismaService } from '@/lib/prisma/prisma.service.js';
import { UserProfileService } from './user-profile.service.js';

describe('UserProfileService', () => {
  it('이름을 갱신한다', async () => {
    const update = vi.fn().mockResolvedValue({ id: 'u1', name: '새이름' });
    const service = new UserProfileService({
      user: { update },
    } as unknown as PrismaService);
    await service.update('u1', { name: '새이름' });
    expect(update).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { name: '새이름' },
    });
  });
});
