import { ApiProperty, ApiSchema } from '@nestjs/swagger';

/** formatted 에 쓰는 시간대. 사용자가 한국이므로 KST 로 보여준다 (디버깅용) */
const DEBUG_TIME_ZONE = 'Asia/Seoul';

const formatter = new Intl.DateTimeFormat('en-US', {
  timeZone: DEBUG_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

/** 2026-12-05 21:30:00 형식 (KST) */
function formatKst(date: Date): string {
  const part = Object.fromEntries(
    formatter.formatToParts(date).map(({ type, value }) => [type, value]),
  );
  return `${part.year}-${part.month}-${part.day} ${part.hour}:${part.minute}:${part.second}`;
}

/**
 * 응답에 날짜·시각을 담을 때 쓰는 공통 형식.
 * 프론트는 utc 만 사용하고, formatted 는 사람이 응답을 읽을 때(디버깅)만 본다.
 */
@ApiSchema({
  description:
    '날짜·시각. 프론트엔드는 반드시 utc 만 사용한다 (표시용 변환도 utc 로 한다). formatted 는 디버깅 전용이며 형식이 바뀔 수 있다.',
})
export class DateResponse {
  @ApiProperty({
    description:
      'UTC 기준 Unix epoch 밀리초 (Date.getTime()). 프론트엔드는 이 값만 사용한다. new Date(utc) 로 바꿔 사용자 시간대로 표시한다.',
    type: 'integer',
    format: 'int64',
    example: 1796473800000,
  })
  utc: number;

  @ApiProperty({
    description:
      '[디버깅 전용] KST(Asia/Seoul) 기준 "YYYY-MM-DD HH:mm:ss". 응답을 사람이 읽기 쉽게 하려는 값으로, 프론트엔드에서 사용하면 안 된다 (파싱·표시 금지, 형식이 예고 없이 바뀔 수 있음). 프론트는 utc 를 사용한다.',
    example: '2026-12-05 21:30:00',
  })
  formatted: string;

  static from(date: Date): DateResponse {
    return { utc: date.getTime(), formatted: formatKst(date) };
  }
}
