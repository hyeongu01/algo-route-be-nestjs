import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/lib/prisma/prisma.service.js';
import type { Prisma, UserTagLevel } from '@/lib/prisma/generated/client.js';
import {
  ALL_TAG_ID,
  applySolve,
  levelFrom,
  onboardingShare,
  rebuild,
  withAll,
  type SolvedSnapshot,
  type TagLevelState,
} from '@/lib/problem/tag-level.js';
import {
  OverallLevelResponse,
  TagLevelResponse,
} from './type/tag-level.response.type.js';

type Tx = Prisma.TransactionClient;

/** DATE 컬럼 ↔ KST 날짜 문자열 */
const toDateColumn = (day: string) => new Date(`${day}T00:00:00Z`);
const fromDateColumn = (date: Date) => date.toISOString().slice(0, 10);

function toState(row: UserTagLevel): TagLevelState {
  return {
    sum: row.sum,
    weight: row.weight,
    solvedCount: row.solvedCount,
    day: fromDateColumn(row.day),
    lastSolvedAt: row.lastSolvedAt,
  };
}

function toRow(userId: string, tagId: string, state: TagLevelState) {
  return {
    userId,
    tagId,
    sum: state.sum,
    weight: state.weight,
    solvedCount: state.solvedCount,
    day: toDateColumn(state.day),
    lastSolvedAt: state.lastSolvedAt,
  };
}

/**
 * 태그별 숙련도. 계산은 src/lib/problem/tag-level.ts.
 * - 통과 기록을 남길 때 onSolved 로 이어서 갱신한다 (기록을 만드는 트랜잭션 안에서)
 * - 조회할 때는 저장 상태를 오늘까지 감쇠해 계산한다
 * - 전체 숙련도는 tagId = ALL_TAG_ID 행이다. 모든 통과 기록이 ALL 에도 들어간다
 * - ALL 행이 없는 사용자(이 기능 전에 푼 기록만 있는 사용자)는 전체 통과 기록으로 만든다
 * 같은 사용자의 갱신은 advisory lock 으로 줄 세운다.
 */
@Injectable()
export class TagLevelsService {
  constructor(private readonly prisma: PrismaService) {}

  /** 트랜잭션이 끝날 때까지 이 사용자의 숙련도 갱신을 줄 세운다 */
  async lock(tx: Tx, userId: string): Promise<void> {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`tag-level:${userId}`}))`;
  }

  /**
   * 통과 기록 하나를 반영한다. 기록을 만든 트랜잭션 안에서 lock 을 잡은 뒤 부른다.
   * previous: 같은 문제의 이전 최근 통과 기록 (없으면 null)
   */
  async onSolved(
    tx: Tx,
    userId: string,
    solve: SolvedSnapshot,
    previous: SolvedSnapshot | null,
  ): Promise<void> {
    // ALL 행이 없으면 이 기능 전의 기록이 있을 수 있으니 전체 기록으로 만든다 (방금 만든 기록 포함)
    if (!(await this.isInitialized(tx, userId))) {
      await this.rebuildInTx(tx, userId);
      return;
    }

    const current = withAll(solve);
    const before = previous ? withAll(previous) : null;
    const tagIds = [...new Set([...current.tagIds, ...(before?.tagIds ?? [])])];
    const rows = await tx.userTagLevel.findMany({
      where: { userId, tagId: { in: tagIds } },
    });
    const states = new Map(rows.map((r) => [r.tagId, toState(r)]));
    const updated = applySolve(states, current, before);

    // 지워진 태그는 저장하지 않는다
    const existing = await this.existingTagIds(tx, [...updated.keys()]);
    for (const [tagId, state] of updated) {
      if (!existing.has(tagId)) continue;
      const row = toRow(userId, tagId, state);
      await tx.userTagLevel.upsert({
        where: { userId_tagId: { userId, tagId } },
        create: row,
        update: row,
      });
    }
  }

  /** 모든 태그의 내 레벨 (slug 순). slugs 가 있으면 그 태그만 */
  async list(
    userId: string,
    slugs?: string[],
    now = new Date(),
  ): Promise<TagLevelResponse[]> {
    const rows = await this.loadStates(userId);
    const [tags, onboarding] = await Promise.all([
      this.prisma.tag.findMany({
        where: slugs?.length ? { slug: { in: slugs } } : undefined,
        orderBy: { slug: 'asc' },
        select: { id: true, slug: true, name: true },
      }),
      this.prisma.userOnboarding.findUnique({
        where: { userId },
        select: { temperature: true },
      }),
    ]);
    const states = new Map(rows.map((r) => [r.tagId, toState(r)]));
    return tags.map((tag) => {
      const state = states.get(tag.id);
      return TagLevelResponse.from(
        tag,
        levelFrom(state, onboarding?.temperature ?? null, now),
        state && state.solvedCount > 0 ? state.lastSolvedAt : null,
      );
    });
  }

  /** 전체 숙련도 (모든 통과 기록, 태그 숙련도와 같은 식) */
  async overall(
    userId: string,
    now = new Date(),
  ): Promise<OverallLevelResponse> {
    const [rows, onboarding] = await Promise.all([
      this.loadStates(userId),
      this.prisma.userOnboarding.findUnique({
        where: { userId },
        select: { temperature: true },
      }),
    ]);
    const row = rows.find((r) => r.tagId === ALL_TAG_ID);
    const state = row ? toState(row) : undefined;
    const base = onboarding?.temperature ?? null;
    return OverallLevelResponse.from(
      levelFrom(state, base, now),
      base,
      onboardingShare(state),
    );
  }

  /** ALL 행이 있으면 통과 기록이 반영된 사용자다 */
  private async isInitialized(tx: Tx, userId: string): Promise<boolean> {
    const all = await tx.userTagLevel.findUnique({
      where: { userId_tagId: { userId, tagId: ALL_TAG_ID } },
      select: { tagId: true },
    });
    return all !== null;
  }

  /** 저장 상태. ALL 행이 없는데 통과 기록이 있으면 전체 기록으로 만든다 */
  private async loadStates(userId: string): Promise<UserTagLevel[]> {
    const rows = await this.prisma.userTagLevel.findMany({ where: { userId } });
    if (rows.some((r) => r.tagId === ALL_TAG_ID)) return rows;
    const solved = await this.prisma.attempt.findFirst({
      where: { userId, result: 'solved' },
      select: { id: true },
    });
    if (!solved) return [];
    return this.prisma.$transaction(async (tx) => {
      await this.lock(tx, userId);
      // 기다리는 동안 다른 요청이 만들었을 수 있다
      const again = await tx.userTagLevel.findMany({ where: { userId } });
      if (again.some((r) => r.tagId === ALL_TAG_ID)) return again;
      await this.rebuildInTx(tx, userId);
      return tx.userTagLevel.findMany({ where: { userId } });
    });
  }

  /** 전체 통과 기록으로 이 사용자의 상태를 다시 만든다. lock 을 잡은 트랜잭션에서 부른다 */
  async rebuildInTx(tx: Tx, userId: string): Promise<void> {
    const attempts = await tx.attempt.findMany({
      where: { userId, result: 'solved' },
      select: {
        problemId: true,
        temperature: true,
        tagIds: true,
        createdAt: true,
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const states = rebuild(attempts.map(withAll));
    const existing = await this.existingTagIds(tx, [...states.keys()]);
    await tx.userTagLevel.deleteMany({ where: { userId } });
    await tx.userTagLevel.createMany({
      data: [...states]
        .filter(([tagId]) => existing.has(tagId))
        .map(([tagId, state]) => toRow(userId, tagId, state)),
    });
  }

  /** ids 중 저장할 id: 지금 있는 태그와 ALL */
  private async existingTagIds(tx: Tx, ids: string[]): Promise<Set<string>> {
    const tagIds = ids.filter((id) => id !== ALL_TAG_ID);
    const tags =
      tagIds.length === 0
        ? []
        : await tx.tag.findMany({
            where: { id: { in: tagIds } },
            select: { id: true },
          });
    return new Set([ALL_TAG_ID, ...tags.map((t) => t.id)]);
  }
}
