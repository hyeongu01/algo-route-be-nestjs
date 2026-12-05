import {
  Controller,
  Get,
  Header,
  NotFoundException,
  Param,
} from '@nestjs/common';
import { Public } from '@/lib/auth/decorators/public.decorator.js';
import { RawResponse } from '@/common/response/raw-response.decorator.js';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

// src/module/webpage 와 dist/module/webpage 모두 세 단계 위가 프로젝트 루트
const HTML_DIR = resolve(import.meta.dirname, '../../../docs/html');
// 경로 조작(../ 등)을 막기 위해 영문·숫자·하이픈만 허용
const NAME_PATTERN = /^[a-z0-9-]+$/i;

/**
 * docs/html 폴더의 HTML 을 그대로 보여준다 (로그인 테스트 페이지 등).
 * GET /webpage/html/login-test → docs/html/login-test.html
 * (/webpage prefix 는 app.routes.ts 의 RouterModule 이 붙인다)
 */
@Public()
@RawResponse() // HTML 을 그대로 보낸다
@Controller('html')
export class WebpageController {
  @Get(':name')
  @Header('Content-Type', 'text/html; charset=utf-8')
  async html(@Param('name') name: string): Promise<string> {
    if (!NAME_PATTERN.test(name)) throw new NotFoundException();
    try {
      return await readFile(resolve(HTML_DIR, `${name}.html`), 'utf-8');
    } catch {
      throw new NotFoundException();
    }
  }
}
