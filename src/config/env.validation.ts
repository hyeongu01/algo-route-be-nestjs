import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  Min,
  ValidateIf,
  validateSync,
} from 'class-validator';
import { plainToInstance, Transform } from 'class-transformer';
import { LlmProvider } from '@/config/namespace/llm.config.js';
import { parseOrigins } from '@/config/namespace/cors.config.js';

export enum NodeEnv {
  DEV = 'dev',
  PROD = 'prod',
}

class EnvVariable {
  @IsEnum(NodeEnv)
  NODE_ENV: NodeEnv;

  // --- App ---
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(65535)
  PORT?: number; // 기본값 3000

  @IsUrl({ require_tld: false, require_protocol: true })
  APP_URL: string = 'http://localhost:3000';

  @IsUrl({ require_tld: false, require_protocol: true })
  FRONTEND_URL: string = 'http://localhost:5173';

  /** 쉼표로 여러 개. 비우면 모든 origin 허용 */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? parseOrigins(value) : value,
  )
  @IsUrl({ require_tld: false, require_protocol: true }, { each: true })
  CORS_ORIGINS?: string[];

  // --- Database ---
  @IsString()
  @IsNotEmpty()
  @IsUrl({
    protocols: ['postgresql', 'postgres'],
    require_tld: false,
    require_protocol: true,
  })
  DATABASE_URL: string;

  @IsOptional()
  @IsString()
  DB_CA_PATH?: string;

  // --- LLM ---
  @IsOptional()
  @IsEnum(LlmProvider)
  LLM_PROVIDER?: LlmProvider;

  @ValidateIf((env: EnvVariable) => env.LLM_PROVIDER === LlmProvider.ANTHROPIC)
  @IsNotEmpty()
  @IsString()
  ANTHROPIC_API_KEY?: string;

  @ValidateIf((env: EnvVariable) => env.LLM_PROVIDER === LlmProvider.OPENAI)
  @IsNotEmpty()
  @IsString()
  OPENAI_API_KEY?: string;

  @ValidateIf((env: EnvVariable) => env.LLM_PROVIDER === LlmProvider.OPENROUTER)
  @IsNotEmpty()
  @IsString()
  OPENROUTER_API_KEY?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  AI_RECOMMEND_DAILY_LIMIT: number = 5;

  @IsOptional()
  @IsInt()
  @Min(0)
  AI_ANALYSIS_DAILY_LIMIT: number = 5;

  // --- oauth ---
  @IsNotEmpty()
  @IsString()
  GOOGLE_CLIENT_ID: string;

  @IsNotEmpty()
  @IsString()
  GOOGLE_CLIENT_SECRET: string;

  // --- CMS 관리자 (둘 다 비우면 CMS 로그인 꺼짐) ---
  @IsOptional()
  @IsEmail()
  ADMIN_EMAIL?: string;

  /** 인증 앱 비밀값. base32 32자 이상(160비트). node scripts/admin-totp.mjs 로 만든다 */
  @ValidateIf((env: EnvVariable) => !!env.ADMIN_EMAIL)
  @IsNotEmpty({
    message: 'ADMIN_EMAIL 을 정하면 ADMIN_TOTP_SECRET 도 필요하다',
  })
  @Matches(/^[A-Z2-7]{32,}$/, {
    message:
      'ADMIN_TOTP_SECRET 은 base32 대문자 32자 이상 (node scripts/admin-totp.mjs)',
  })
  ADMIN_TOTP_SECRET?: string;

  // --- redis ---
  @IsNotEmpty()
  @IsString()
  REDIS_HOST: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(65535)
  REDIS_PORT: number = 6379;

  @IsOptional()
  @IsString()
  REDIS_USERNAME?: string;

  @IsOptional()
  @IsString()
  REDIS_PASSWORD?: string;

  @IsOptional()
  @Transform(({ obj, key }) => obj[key] === 'true' || obj[key] === true)
  @IsBoolean()
  REDIS_TLS?: boolean;
}

export function validate(config: Record<string, unknown>) {
  const validatedConfig = plainToInstance(EnvVariable, config, {
    enableImplicitConversion: true, // "3000" => 3000 자동변환
  });
  const errors = validateSync(validatedConfig, {
    skipMissingProperties: false,
  });
  if (errors.length > 0)
    throw new Error(
      `환경변수 검증 실패: \n${errors.map((e) => e.toString()).join('\n')}`,
    );
  return validatedConfig;
}
