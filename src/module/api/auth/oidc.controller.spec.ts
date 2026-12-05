import {
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { OidcRejectedError } from '@/lib/auth/oidc-rejected.error.js';
import { errorPath } from './oidc.controller.js';

describe('OIDC 실패 시 이동 경로 (errorPath)', () => {
  it.each([
    [new OidcRejectedError('email_taken'), '/login?error=email_taken'],
    [
      new OidcRejectedError('already_linked'),
      '/settings/account?error=already_linked',
    ],
    [new ForbiddenException('account not allowed'), '/login?error=not_allowed'],
    [new UnauthorizedException(), '/login?error=failed'],
    [new NotFoundException(), '/login?error=failed'],
  ])('%s → %s', (error, path) => {
    expect(errorPath(error)).toBe(path);
  });
});
