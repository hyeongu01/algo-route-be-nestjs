import { DateResponse } from '@/common/type/date.response.type.js';
import { parseProblemMeta } from '@/lib/problem/problem-meta.js';
import type { Problem, Tag } from '@/lib/prisma/generated/client.js';
import type {
  CmsProblemDetailResponse,
  CmsProblemListItemResponse,
} from './type/cms-problem.response.type.js';

export type CmsProblemRow = Problem & {
  tags: { tag: Tag }[];
  _count: { attempts: number };
};

export function toCmsListItem(
  problem: CmsProblemRow,
): CmsProblemListItemResponse {
  return {
    id: problem.id,
    platform: problem.platform,
    externalId: problem.externalId,
    title: problem.title,
    url: problem.url,
    spice: problem.spice,
    tags: problem.tags.map(({ tag }) => ({ slug: tag.slug, name: tag.name })),
    leetcode:
      problem.platform === 'leetcode'
        ? parseProblemMeta('leetcode', problem.meta)
        : null,
    programmers:
      problem.platform === 'programmers'
        ? parseProblemMeta('programmers', problem.meta)
        : null,
    hasSummary: !!problem.summary,
    hasConstraints: !!problem.constraints,
    attemptCount: problem._count.attempts,
    createdAt: DateResponse.from(problem.createdAt),
    updatedAt: DateResponse.from(problem.updatedAt),
  };
}

export function toCmsDetail(problem: CmsProblemRow): CmsProblemDetailResponse {
  return Object.assign(toCmsListItem(problem), {
    summary: problem.summary,
    constraints: problem.constraints,
  });
}
