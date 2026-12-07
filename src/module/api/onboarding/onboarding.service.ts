import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '@/lib/prisma/prisma.service.js';
import { Platform } from '@/lib/prisma/generated/enums.js';
import type { Prisma } from '@/lib/prisma/generated/client.js';
import { estimateTemperature } from '@/lib/problem/initial-temperature.js';
import { toListItem } from '@/module/api/problems/problem.mapper.js';
import type { ProblemListItemResponse } from '@/module/api/problems/type/problem.response.type.js';
import type { OnboardingBody } from './dto/onboarding.body.js';
import type { UpdatePreferencesBody } from './dto/update-preferences.body.js';
import {
  OnboardingResponse,
  PreferencesResponse,
  UserSettingsResponse,
} from './type/user-settings.response.type.js';

/** 질문할 문제를 고르는 온도 구간 (쉬운 것 → 어려운 것) */
const BANDS = [
  [0, 19],
  [20, 39],
  [40, 59],
  [60, 79],
  [80, 100],
] as const;
/** 구간마다 고르는 최대 문제 수 */
const PER_BAND = 2;
/** 구간 안에서 번갈아 고르는 플랫폼 순서 */
const PROBE_PLATFORMS = [Platform.leetcode, Platform.programmers] as const;

const TAGS = {
  include: { tag: true },
  orderBy: { tag: { slug: 'asc' } },
} as const;

@Injectable()
export class OnboardingService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 온보딩에서 물어볼 문제. 구간마다 플랫폼을 번갈아 최대 2개.
   * 정렬이 고정이라 같은 데이터면 항상 같은 결과다.
   */
  async probes(): Promise<ProblemListItemResponse[]> {
    const queries = BANDS.flatMap(([gte, lte]) =>
      PROBE_PLATFORMS.map((platform) =>
        this.prisma.problem.findMany({
          where: { platform, temperature: { gte, lte } },
          orderBy: { externalId: 'asc' },
          take: PER_BAND,
          include: { tags: TAGS },
        }),
      ),
    );
    const results = await this.prisma.$transaction(queries);

    const out: ProblemListItemResponse[] = [];
    for (let band = 0; band < BANDS.length; band++) {
      const [first, second] = [
        results[band * 2],
        results[band * 2 + 1],
      ] as const;
      // leetcode[0], programmers[0], leetcode[1], programmers[1] 중 있는 것으로 앞에서 PER_BAND 개
      const order = [first[0], second[0], first[1], second[1]].filter(
        (p) => p !== undefined,
      );
      out.push(...order.slice(0, PER_BAND).map((p) => toListItem(p, null)));
    }
    return out;
  }

  async settings(userId: string): Promise<UserSettingsResponse> {
    const [onboarding, preference] = await Promise.all([
      this.prisma.userOnboarding.findUnique({ where: { userId } }),
      this.prisma.userPreference.findUnique({ where: { userId } }),
    ]);
    return {
      onboarding: onboarding ? OnboardingResponse.from(onboarding) : null,
      preferences: PreferencesResponse.from(preference),
    };
  }

  /**
   * 답변으로 초기 온도를 추정해 저장한다 (덮어쓰기).
   * 같은 문제는 마지막 답만 쓰고, 없는 문제는 버린다. 문제 온도는 클라이언트가 아닌 DB 값을 쓴다.
   */
  async saveOnboarding(
    userId: string,
    body: OnboardingBody,
  ): Promise<OnboardingResponse> {
    // 마지막 답을 쓰되, 처음 나온 위치를 유지한다
    const latest = new Map<string, OnboardingBody['answers'][number]>();
    for (const answer of body.answers) {
      latest.set(`${answer.platform}:${answer.externalId}`, answer);
    }
    const asked = [...latest.values()];

    const problems = await this.prisma.problem.findMany({
      where: {
        OR: asked.map(({ platform, externalId }) => ({ platform, externalId })),
      },
      select: { id: true, platform: true, externalId: true, temperature: true },
    });
    const byKey = new Map(
      problems.map((p) => [`${p.platform}:${p.externalId}`, p]),
    );

    const answers = asked.flatMap((answer) => {
      const problem = byKey.get(`${answer.platform}:${answer.externalId}`);
      return problem
        ? [
            {
              problemId: problem.id,
              platform: problem.platform,
              externalId: problem.externalId,
              temperature: problem.temperature,
              easy: answer.easy,
            },
          ]
        : [];
    });
    if (answers.length === 0) {
      throw new BadRequestException({
        message: '답변한 문제를 하나도 찾을 수 없다',
        errorCode: 'onboarding_no_known_problems',
      });
    }

    const temperature = estimateTemperature(answers);
    const row = await this.prisma.userOnboarding.upsert({
      where: { userId },
      create: { userId, temperature, answers },
      update: { temperature, answers, completedAt: new Date() },
    });
    return OnboardingResponse.from(row);
  }

  /** 없어도 성공 (멱등) */
  async deleteOnboarding(userId: string): Promise<void> {
    await this.prisma.userOnboarding.deleteMany({ where: { userId } });
  }

  /** 생략한 필드는 그대로, defaultLanguage: null 은 "지정 안 함" */
  async updatePreferences(
    userId: string,
    body: UpdatePreferencesBody,
  ): Promise<PreferencesResponse> {
    const platforms = body.platforms ?? undefined;
    const update: Prisma.UserPreferenceUpdateInput = {
      ...(platforms !== undefined && { platforms }),
      ...(body.defaultLanguage !== undefined && {
        defaultLanguage: body.defaultLanguage,
      }),
    };
    const row = await this.prisma.userPreference.upsert({
      where: { userId },
      create: {
        userId,
        platforms: platforms ?? Object.values(Platform),
        defaultLanguage: body.defaultLanguage ?? null,
      },
      update,
    });
    return PreferencesResponse.from(row);
  }
}
