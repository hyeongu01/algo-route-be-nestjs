import { Test, TestingModule } from '@nestjs/testing';
import { SignInService } from '@nestjs/authentication';
import { UnauthorizedException } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import type { User } from '@/lib/prisma/generated/client.js';

describe('AuthController', () => {
  let controller: AuthController;
  const signOut = vi.fn<() => Promise<boolean>>();

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [{ provide: SignInService, useValue: { signOut } }],
    }).compile();

    controller = module.get(AuthController);
    signOut.mockReset();
  });

  it('me 는 공개해도 되는 필드만 돌려준다', () => {
    const user = {
      id: 'u1',
      email: 'a@b.com',
      name: 'kim',
      picture: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    } satisfies User;
    expect(controller.me(user)).toEqual({
      id: 'u1',
      email: 'a@b.com',
      name: 'kim',
      picture: null,
    });
  });

  it('세션이 없으면 logout 은 401', async () => {
    signOut.mockResolvedValue(false);
    await expect(controller.logout()).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
