import { ConflictException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '@/lib/prisma/prisma.service.js';
import { IdentityService } from './identity.service.js';

describe('IdentityService.unlink', () => {
  const findMany = vi.fn();
  const remove = vi.fn();
  const queryRaw = vi.fn();
  const tx = {
    $queryRaw: queryRaw,
    userIdentity: { findMany, delete: remove },
  };
  const prisma = {
    $transaction: (fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
  } as unknown as PrismaService;
  const service = new IdentityService(prisma);

  beforeEach(() => {
    findMany.mockReset();
    remove.mockReset();
    queryRaw.mockReset();
  });

  it('둘 이상이면 해제하고, 먼저 사용자 행을 잠근다', async () => {
    findMany.mockResolvedValue([{ id: 'i1' }, { id: 'i2' }]);
    await service.unlink('me', 'i2');
    expect(queryRaw).toHaveBeenCalled();
    expect(remove).toHaveBeenCalledWith({ where: { id: 'i2' } });
  });

  it('마지막 하나는 409', async () => {
    findMany.mockResolvedValue([{ id: 'i1' }]);
    await expect(service.unlink('me', 'i1')).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(remove).not.toHaveBeenCalled();
  });

  it('내 연동이 아니면 404', async () => {
    findMany.mockResolvedValue([{ id: 'i1' }, { id: 'i2' }]);
    await expect(service.unlink('me', 'other')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(remove).not.toHaveBeenCalled();
  });
});
