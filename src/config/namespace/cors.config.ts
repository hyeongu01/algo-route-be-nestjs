import { registerAs } from '@nestjs/config';

/**
 * "https://a.com, https://b.com" → ['https://a.com', 'https://b.com']
 * 공백과 빈 항목은 버리고, 끝의 '/' 는 지운다 (브라우저의 Origin 헤더에는 없다).
 */
export function parseOrigins(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

export const corsConfig = registerAs('cors', () => ({
  /** CORS 허용 origin 목록. 비어 있으면 모든 origin 을 허용한다. */
  origins: parseOrigins(process.env.CORS_ORIGINS),
}));
