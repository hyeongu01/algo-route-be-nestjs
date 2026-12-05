import type { Platform } from '@/lib/prisma/generated/client.js';

/**
 * Problem.meta (JSON) 의 플랫폼별 형식.
 * DB 는 "객체인지"만 확인하므로, 쓸 때와 읽을 때 parseProblemMeta 로 검증한다.
 * 필드를 바꾸면 기존 행도 이 형식을 따르도록 데이터 마이그레이션을 같이 한다.
 */
export interface LeetcodeMeta {
  /** 화면에 보이는 번호 (283. Move Zeroes) */
  questionId: number;
  difficulty: 'easy' | 'medium' | 'hard';
  /** 유료(Premium) 문제 */
  isPaidOnly: boolean;
}

export interface ProgrammersMeta {
  /** Lv.0 ~ Lv.5 */
  level: number;
  /** 분류. 예: "해시", "연습문제", "PCCP 기출문제" */
  category?: string;
}

export interface ProblemMetaByPlatform {
  leetcode: LeetcodeMeta;
  programmers: ProgrammersMeta;
}

export type ProblemMeta<P extends Platform = Platform> =
  ProblemMetaByPlatform[P];

export class InvalidProblemMetaError extends Error {
  constructor(platform: Platform, reason: string) {
    super(`${platform} 문제의 meta 형식이 잘못됨: ${reason}`);
  }
}

const LEETCODE_DIFFICULTIES = ['easy', 'medium', 'hard'] as const;

/**
 * 플랫폼에 맞는 meta 인지 검사하고, 알려진 필드만 담아 돌려준다 (모르는 필드는 버린다).
 * 형식이 틀리면 InvalidProblemMetaError.
 */
export function parseProblemMeta<P extends Platform>(
  platform: P,
  value: unknown,
): ProblemMeta<P> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new InvalidProblemMetaError(platform, '객체가 아님');
  }
  const meta = value as Record<string, unknown>;
  const fail = (reason: string) =>
    new InvalidProblemMetaError(platform, reason);

  switch (platform) {
    case 'leetcode': {
      const { questionId, difficulty, isPaidOnly } = meta;
      if (!Number.isInteger(questionId) || (questionId as number) < 1) {
        throw fail('questionId 는 1 이상의 정수');
      }
      if (
        !LEETCODE_DIFFICULTIES.includes(
          difficulty as LeetcodeMeta['difficulty'],
        )
      ) {
        throw fail('difficulty 는 easy | medium | hard');
      }
      if (typeof isPaidOnly !== 'boolean') {
        throw fail('isPaidOnly 는 boolean');
      }
      return {
        questionId,
        difficulty,
        isPaidOnly,
      } as LeetcodeMeta as ProblemMeta<P>;
    }
    case 'programmers': {
      const { level, category } = meta;
      if (
        !Number.isInteger(level) ||
        (level as number) < 0 ||
        (level as number) > 5
      ) {
        throw fail('level 은 0~5 정수');
      }
      if (category !== undefined && typeof category !== 'string') {
        throw fail('category 는 문자열');
      }
      return {
        level,
        ...(category !== undefined && { category }),
      } as ProgrammersMeta as ProblemMeta<P>;
    }
    default:
      throw fail('지원하지 않는 플랫폼');
  }
}
