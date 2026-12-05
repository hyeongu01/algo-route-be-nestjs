import { Test, TestingModule } from '@nestjs/testing';
import { SignInService } from '@nestjs/authentication';
import { UnauthorizedException } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import { ApiAuthGuard } from '@/lib/auth/guards/api-auth.guard.js';

describe('AuthController', () => {
  let controller: AuthController;
  const signOut = vi.fn<() => Promise<boolean>>();

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [{ provide: SignInService, useValue: { signOut } }],
    })
      .overrideGuard(ApiAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get(AuthController);
    signOut.mockReset();
  });

  it('세션이 없으면 logout 은 401', async () => {
    signOut.mockResolvedValue(false);
    await expect(controller.logout()).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
