import { ConflictException } from '@nestjs/common';

/**
 * 소셜 로그인 콜백에서 거부한 사유. OidcController 가 프론트로 보낼 오류 코드로 쓴다.
 * - email_taken: 같은 이메일로 이미 가입됨 → 기존 수단으로 로그인 후 연동해야 한다
 * - already_linked: 연동하려는 계정이 다른 사용자에 이미 연결됨
 */
export type OidcRejectReason = 'email_taken' | 'already_linked';

export class OidcRejectedError extends ConflictException {
  constructor(readonly reason: OidcRejectReason) {
    super(reason);
  }
}
