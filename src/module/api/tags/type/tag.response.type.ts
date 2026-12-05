import { ApiProperty } from '@nestjs/swagger';

export class TagResponse {
  @ApiProperty({ description: '필터에 쓰는 값', example: 'sliding-window' })
  slug: string;

  @ApiProperty({ description: '화면 표시 이름', example: '슬라이딩 윈도우' })
  name: string;
}

export class TagWithCountResponse extends TagResponse {
  @ApiProperty({ description: '이 태그가 붙은 문제 수', example: 12 })
  problemCount: number;
}
