import { ApiProperty } from '@nestjs/swagger';
import { DateResponse } from '@/common/type/date.response.type.js';
import type {
  UserOnboarding,
  UserPreference,
} from '@/lib/prisma/generated/client.js';
import { Language, Platform } from '@/lib/prisma/generated/enums.js';

const PLATFORMS = Object.values(Platform);
const isPlatform = (v: unknown): v is Platform =>
  PLATFORMS.includes(v as Platform);

export class OnboardingAnswerResponse {
  @ApiProperty({ enum: Platform, enumName: 'Platform' })
  platform: Platform;

  @ApiProperty({ example: 'move-zeroes' })
  externalId: string;

  @ApiProperty({
    description: '답한 시점의 문제 온도 0~100',
    type: 'integer',
    minimum: 0,
    maximum: 100,
  })
  temperature: number;

  @ApiProperty({ description: 'true: 쉬워요' })
  easy: boolean;
}

/** jsonb 항목이 저장 형식이면 응답으로 바꾼다. 모양이 틀리면 null */
function toAnswer(raw: unknown): OnboardingAnswerResponse | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { platform, externalId, temperature, easy } = raw as Record<
    string,
    unknown
  >;
  if (
    !isPlatform(platform) ||
    typeof externalId !== 'string' ||
    typeof temperature !== 'number' ||
    typeof easy !== 'boolean'
  ) {
    return null;
  }
  return { platform, externalId, temperature, easy };
}

export class OnboardingResponse {
  @ApiProperty({
    description: '추정한 초기 온도 (10~90 정수)',
    type: 'integer',
    minimum: 10,
    maximum: 90,
  })
  temperature: number;

  @ApiProperty({
    type: [OnboardingAnswerResponse],
    description: '추정에 쓴 답변 (보낸 순서, 없는 문제 제외)',
  })
  answers: OnboardingAnswerResponse[];

  @ApiProperty({
    type: DateResponse,
    description: '마지막으로 온보딩을 마친 시각',
  })
  completedAt: DateResponse;

  /** answers(jsonb)는 모양이 맞는 항목만 낸다 */
  static from(row: UserOnboarding): OnboardingResponse {
    const raw = Array.isArray(row.answers) ? row.answers : [];
    return {
      temperature: row.temperature,
      answers: raw.map(toAnswer).filter((a) => a !== null),
      completedAt: DateResponse.from(row.completedAt),
    };
  }
}

export class PreferencesResponse {
  @ApiProperty({
    enum: Platform,
    enumName: 'Platform',
    isArray: true,
    description: '추천 대상 플랫폼. 저장 전이면 전부',
  })
  platforms: Platform[];

  @ApiProperty({
    enum: Language,
    enumName: 'Language',
    nullable: true,
    description: '기본 언어. 지정 안 했으면 null',
  })
  defaultLanguage: Language | null;

  @ApiProperty({
    type: DateResponse,
    nullable: true,
    description: '마지막 저장 시각. 한 번도 저장하지 않았으면 null (기본값)',
  })
  updatedAt: DateResponse | null;

  /** row 가 없으면(저장한 적 없음) 기본값 */
  static from(row: UserPreference | null): PreferencesResponse {
    if (!row) {
      return {
        platforms: [...PLATFORMS],
        defaultLanguage: null,
        updatedAt: null,
      };
    }
    return {
      platforms: row.platforms,
      defaultLanguage: row.defaultLanguage,
      updatedAt: DateResponse.from(row.updatedAt),
    };
  }
}

export class UserSettingsResponse {
  @ApiProperty({
    type: OnboardingResponse,
    nullable: true,
    description: '온보딩을 안 했으면 null',
  })
  onboarding: OnboardingResponse | null;

  @ApiProperty({ type: PreferencesResponse })
  preferences: PreferencesResponse;
}
