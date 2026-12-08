import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString } from 'class-validator';
import { PageQuery } from '@/common/pagination/page.query.js';
import type { Prisma } from '@/lib/prisma/generated/client.js';

export const TAGS_MATCHES = ['all', 'any'] as const;
export type TagsMatch = (typeof TAGS_MATCHES)[number];

/** tags=a&tags=b 와 tags=a,b 를 모두 받는다 */
export const toStringArray = ({ value }: { value: unknown }): unknown => {
  const list = Array.isArray(value) ? value : [value];
  return list
    .flatMap((v) => (typeof v === 'string' ? v.split(',') : [v]))
    .map((v) => (typeof v === 'string' ? v.trim() : v))
    .filter((v) => v !== '');
};

/**
 * 태그로 거르는 문제 목록 쿼리 (사용자 목록, CMS 목록 공통). page, size 는 PageQuery.
 * 조건은 tagsWhere() 로 만든다.
 */
export class TagFilterPageQuery extends PageQuery {
  @ApiPropertyOptional({
    type: [String],
    description:
      '태그 slug (tags=dp&tags=greedy 또는 tags=dp,greedy). 여러 개일 때 맞추는 방식은 tagsMatch',
  })
  @IsOptional()
  @Transform(toStringArray)
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional({
    enum: TAGS_MATCHES,
    default: 'all',
    description: 'all: tags 를 모두 가진 문제, any: 하나라도 가진 문제',
  })
  @IsOptional()
  @IsIn(TAGS_MATCHES)
  tagsMatch: TagsMatch = 'all';
}

/** 태그 조건. where 의 AND 에 펼쳐 넣는다 */
export function tagsWhere({
  tags,
  tagsMatch,
}: Pick<TagFilterPageQuery, 'tags' | 'tagsMatch'>): Prisma.ProblemWhereInput[] {
  if (!tags?.length) return [];
  // 하나라도 가진 문제
  if (tagsMatch === 'any') {
    return [{ tags: { some: { tag: { slug: { in: tags } } } } }];
  }
  // 모두 가진 문제
  return tags.map((slug) => ({ tags: { some: { tag: { slug } } } }));
}
