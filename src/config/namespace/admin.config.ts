import { registerAs } from '@nestjs/config';

/**
 * CMS 관리자. 관리자 정보는 DB 에 두지 않고 환경변수로만 정한다 (관리자 한 명).
 * 둘 다 없으면 CMS 로그인이 꺼진다.
 */
export const adminConfig = registerAs('admin', () => ({
  /** Google 로그인 이메일이 이것과 같으면 관리자 (소문자로 비교) */
  email: process.env.ADMIN_EMAIL?.trim().toLowerCase() || null,
  /** 인증 앱(TOTP) 비밀값, base32. node scripts/admin-totp.mjs 로 만든다 */
  totpSecret: process.env.ADMIN_TOTP_SECRET?.trim() || null,
}));
