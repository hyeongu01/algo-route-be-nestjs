import { registerAs } from '@nestjs/config';

export const authConfig = registerAs('auth', () => ({
  /** 이 API 서버의 공개 주소. Google 콜백 URL 을 만들 때 쓴다. */
  appUrl: process.env.APP_URL!,
  /** 로그인 후 사용자를 보낼 프론트엔드 주소. CORS 허용 origin 이기도 하다. */
  frontendUrl: process.env.FRONTEND_URL!,
}));
