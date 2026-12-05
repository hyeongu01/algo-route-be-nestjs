import { Prisma } from '@/lib/prisma/generated/client.js';

/** Prisma 가 알려진 DB 오류를 낼 때의 코드 */
const isKnown = (error: unknown, code: string): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;

/** 유니크 제약 위반 */
export const isUniqueViolation = (error: unknown) => isKnown(error, 'P2002');
/** 바꾸거나 지울 행이 없음 */
export const isRecordNotFound = (error: unknown) => isKnown(error, 'P2025');
/** 외래 키 제약 위반 (다른 행이 참조 중이라 지울 수 없음 등) */
export const isForeignKeyViolation = (error: unknown) =>
  isKnown(error, 'P2003');
