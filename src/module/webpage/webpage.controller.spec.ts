import { NotFoundException } from '@nestjs/common';
import { WebpageController } from './webpage.controller.js';

describe('WebpageController', () => {
  const controller = new WebpageController();

  it('docs/html 의 HTML 을 이름으로 읽는다', async () => {
    await expect(controller.html('login-test')).resolves.toContain('<html');
  });

  it.each(['..%2Fpackage', '../package', 'login-test.html', 'a/b', ''])(
    '허용하지 않는 이름(%s)은 404',
    async (name) => {
      await expect(controller.html(name)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    },
  );

  it('없는 파일은 404', async () => {
    await expect(controller.html('no-such-page')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
