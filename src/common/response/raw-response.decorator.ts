import { SetMetadata } from '@nestjs/common';

export const RAW_RESPONSE = 'response:raw';

/** 공용 응답 형식({ statusCode, timestamp, message, data })으로 감싸지 않는다. HTML·파일 등 */
export const RawResponse = () => SetMetadata(RAW_RESPONSE, true);
