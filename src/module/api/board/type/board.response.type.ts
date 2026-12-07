import { ApiProperty } from '@nestjs/swagger';
import { DateResponse } from '@/common/type/date.response.type.js';
import { Platform } from '@/lib/prisma/generated/enums.js';
import type {
  BoardAnswerRow,
  BoardQuestionDetailRow,
  BoardQuestionRow,
} from '../board.include.js';

/** 글쓴이 (공개 필드만) */
export class BoardAuthorResponse {
  @ApiProperty({ description: '표시 이름', example: 'kim' })
  name: string;

  @ApiProperty({
    type: String,
    nullable: true,
    description: '프로필 사진 URL. 없으면 null',
  })
  picture: string | null;
}

/** 질문이 달린 문제 (최근 질문 목록에서 링크용) */
export class BoardProblemResponse {
  @ApiProperty({ enum: Platform, enumName: 'Platform' })
  platform: Platform;

  @ApiProperty({
    example: 'move-zeroes',
    description: '플랫폼의 문제 식별자',
  })
  externalId: string;

  @ApiProperty({ example: 'Move Zeroes' })
  title: string;
}

/** 삭제된 글이면 내용·작성자를 숨기고, 아니면 그대로 돌려준다 (한 곳에서 처리) */
function visible(
  row: {
    authorId: string;
    deletedAt: Date | null;
    spoiler: boolean;
    editedAt: Date | null;
    author: { name: string; picture: string | null };
  },
  userId: string | null,
) {
  const deleted = row.deletedAt !== null;
  return {
    deleted,
    author: deleted
      ? null
      : { name: row.author.name, picture: row.author.picture },
    spoiler: deleted ? false : row.spoiler,
    mine: !deleted && userId !== null && row.authorId === userId,
    editedAt: !deleted && row.editedAt ? DateResponse.from(row.editedAt) : null,
  };
}

export class BoardQuestionResponse {
  @ApiProperty({ description: '질문 id (ULID)' })
  id: string;

  @ApiProperty({ type: BoardProblemResponse })
  problem: BoardProblemResponse;

  @ApiProperty({
    description:
      '삭제된 질문. true 면 title·body 는 빈 문자열, author 는 null, spoiler·mine 은 false, editedAt 은 null',
  })
  deleted: boolean;

  @ApiProperty({
    type: BoardAuthorResponse,
    nullable: true,
    description: '삭제된 글이면 null',
  })
  author: BoardAuthorResponse | null;

  @ApiProperty({ maxLength: 100, description: '삭제된 글이면 빈 문자열' })
  title: string;

  @ApiProperty({ maxLength: 10000, description: '삭제된 글이면 빈 문자열' })
  body: string;

  @ApiProperty({ description: '풀이 내용 포함. 프론트가 가려서 보여준다' })
  spoiler: boolean;

  @ApiProperty({ description: '삭제되지 않은 답변 수' })
  answerCount: number;

  @ApiProperty({
    type: String,
    nullable: true,
    description: '채택된 답변 id. 없으면 null',
  })
  acceptedAnswerId: string | null;

  @ApiProperty({ description: '로그인 사용자가 쓴 글. 비로그인이면 false' })
  mine: boolean;

  @ApiProperty({ type: DateResponse })
  createdAt: DateResponse;

  @ApiProperty({
    type: DateResponse,
    nullable: true,
    description: '작성자가 마지막으로 고친 시각. 고친 적 없으면 null',
  })
  editedAt: DateResponse | null;

  static from(
    row: BoardQuestionRow,
    userId: string | null,
  ): BoardQuestionResponse {
    const v = visible(row, userId);
    return {
      id: row.id,
      problem: {
        platform: row.problem.platform,
        externalId: row.problem.externalId,
        title: row.problem.title,
      },
      deleted: v.deleted,
      author: v.author,
      title: v.deleted ? '' : row.title,
      body: v.deleted ? '' : row.body,
      spoiler: v.spoiler,
      answerCount: row._count.answers,
      acceptedAnswerId: row.acceptedAnswerId,
      mine: v.mine,
      createdAt: DateResponse.from(row.createdAt),
      editedAt: v.editedAt,
    };
  }
}

export class BoardAnswerResponse {
  @ApiProperty({ description: '답변 id (ULID)' })
  id: string;

  @ApiProperty()
  questionId: string;

  @ApiProperty({
    description:
      '삭제된 답변. true 면 body 는 빈 문자열, author 는 null, spoiler·mine 은 false, editedAt 은 null',
  })
  deleted: boolean;

  @ApiProperty({
    type: BoardAuthorResponse,
    nullable: true,
    description: '삭제된 글이면 null',
  })
  author: BoardAuthorResponse | null;

  @ApiProperty({ maxLength: 10000, description: '삭제된 글이면 빈 문자열' })
  body: string;

  @ApiProperty()
  spoiler: boolean;

  @ApiProperty({ description: '채택된 답변 (삭제돼도 유지)' })
  accepted: boolean;

  @ApiProperty({ description: '로그인 사용자가 쓴 글. 비로그인이면 false' })
  mine: boolean;

  @ApiProperty({ type: DateResponse })
  createdAt: DateResponse;

  @ApiProperty({ type: DateResponse, nullable: true })
  editedAt: DateResponse | null;

  /** acceptedAnswerId: 질문의 채택 답변 id */
  static from(
    row: BoardAnswerRow,
    acceptedAnswerId: string | null,
    userId: string | null,
  ): BoardAnswerResponse {
    const v = visible(row, userId);
    return {
      id: row.id,
      questionId: row.questionId,
      deleted: v.deleted,
      author: v.author,
      body: v.deleted ? '' : row.body,
      spoiler: v.spoiler,
      accepted: acceptedAnswerId === row.id,
      mine: v.mine,
      createdAt: DateResponse.from(row.createdAt),
      editedAt: v.editedAt,
    };
  }
}

export class BoardQuestionDetailResponse extends BoardQuestionResponse {
  @ApiProperty({
    type: [BoardAnswerResponse],
    description:
      '채택된 답변 먼저, 그다음 오래된 순. 삭제된 답변도 자리표시(deleted: true)로 포함',
  })
  answers: BoardAnswerResponse[];

  static fromDetail(
    row: BoardQuestionDetailRow,
    userId: string | null,
  ): BoardQuestionDetailResponse {
    const answers = row.answers.map((a) =>
      BoardAnswerResponse.from(a, row.acceptedAnswerId, userId),
    );
    // 채택 먼저, 나머지는 include 순서(오래된 순) 유지 (sort 는 안정 정렬)
    answers.sort((a, b) => Number(b.accepted) - Number(a.accepted));
    return Object.assign(BoardQuestionResponse.from(row, userId), {
      answers,
    });
  }
}
