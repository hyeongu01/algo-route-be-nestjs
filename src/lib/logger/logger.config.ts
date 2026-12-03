import { Params } from 'nestjs-pino';
import { ulid } from 'ulid';

const isProd = process.env.NODE_ENV === 'prod';

/**
 * 쿠키 로그. 세션 쿠키는 그 자체로 로그인 수단이라 운영에서는 이름만 남긴다.
 * 'a=1; b=2' → 개발: 그대로, 운영: 'a=***; b=***'
 */
const maskCookies = (cookie: string): string =>
  isProd
    ? cookie
        .split(';')
        .map((part) => `${part.split('=')[0].trim()}=***`)
        .join('; ')
    : cookie;

/** Set-Cookie 는 '이름=값; 속성...' 이라 앞의 이름=값만 가린다 */
const maskSetCookie = (header: string | string[]): string | string[] => {
  if (!isProd) return header;
  const list = Array.isArray(header) ? header : [header];
  return list.map((c) => c.replace(/^([^=]+)=[^;]*/, '$1=***'));
};

export const loggerConfig: Params = {
  assignResponse: true,
  pinoHttp: {
    level: isProd ? 'info' : 'debug',
    transport: isProd
      ? { target: 'pino/file', options: { destination: 1 } }
      : { target: 'pino-pretty' },
    autoLogging: {
      ignore: (req) => ['/health'].includes((req.url ?? '').split('?')[0]),
    },
    genReqId: (req, res) => {
      const existing = req.headers['x-request-id'];
      if (existing) return existing;
      const id = ulid();
      res.setHeader('x-request-id', id);
      return id;
    },
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method.toUpperCase(),
          url: req.url,
          ...(req.headers.cookie && {
            cookie: maskCookies(req.headers.cookie),
          }),
        };
      },
      res(res) {
        const headers = res.headers ?? {};
        return {
          statusCode: res.statusCode,
          headers: {
            ...headers,
            ...(headers['set-cookie'] && {
              'set-cookie': maskSetCookie(headers['set-cookie']),
            }),
          },
        };
      },
    },
    customLogLevel: (_req, res, err) => {
      if (err || res.statusCode >= 500) return 'error';
      if (res.statusCode >= 400) return 'warn';
      return 'info';
    },
  },
};
