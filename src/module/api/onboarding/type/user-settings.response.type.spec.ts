import type {
  UserOnboarding,
  UserPreference,
} from '@/lib/prisma/generated/client.js';
import {
  OnboardingResponse,
  PreferencesResponse,
} from './user-settings.response.type.js';

const at = new Date('2026-12-07T00:00:00Z');

describe('OnboardingResponse.from', () => {
  it('모양이 틀린 jsonb 항목은 버린다', () => {
    const row: UserOnboarding = {
      userId: 'u1',
      temperature: 40,
      completedAt: at,
      answers: [
        {
          problemId: 'p1',
          platform: 'leetcode',
          externalId: 'two-sum',
          temperature: 20,
          easy: true,
        },
        { platform: 'baekjoon', externalId: 'x', temperature: 1, easy: true },
        { platform: 'leetcode', externalId: 1, temperature: 1, easy: true },
        { platform: 'leetcode', externalId: 'y', temperature: 1 },
        null,
        'str',
      ],
    };

    const res = OnboardingResponse.from(row);

    expect(res.temperature).toBe(40);
    expect(res.answers).toEqual([
      {
        platform: 'leetcode',
        externalId: 'two-sum',
        temperature: 20,
        easy: true,
      },
    ]);
    expect(res.completedAt.utc).toBe(at.getTime());
  });

  it('answers 가 배열이 아니면 빈 배열', () => {
    const row = {
      userId: 'u1',
      temperature: 30,
      completedAt: at,
      answers: { a: 1 },
    } as UserOnboarding;
    expect(OnboardingResponse.from(row).answers).toEqual([]);
  });
});

describe('PreferencesResponse.from', () => {
  it('행이 없으면 기본값 (플랫폼 전부, 언어 없음, updatedAt null)', () => {
    expect(PreferencesResponse.from(null)).toEqual({
      platforms: ['programmers', 'leetcode'],
      defaultLanguage: null,
      updatedAt: null,
    });
  });

  it('행이 있으면 그대로', () => {
    const row: UserPreference = {
      userId: 'u1',
      platforms: ['leetcode'],
      defaultLanguage: 'python',
      updatedAt: at,
    };
    const res = PreferencesResponse.from(row);
    expect(res.platforms).toEqual(['leetcode']);
    expect(res.defaultLanguage).toBe('python');
    expect(res.updatedAt?.utc).toBe(at.getTime());
  });
});
