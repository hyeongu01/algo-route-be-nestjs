import { applyDecorators, type Type } from '@nestjs/common';
import { ApiExtraModels, ApiResponse, getSchemaPath } from '@nestjs/swagger';
import { SuccessResponse } from './api-response.type.js';

/**
 * 공용 응답으로 감싼 정상 응답을 Swagger 에 문서화한다.
 * @ApiSuccessResponse(UserResponse)            → data: UserResponse
 * @ApiSuccessResponse(UserResponse, { isArray: true }) → data: UserResponse[]
 */
export const ApiSuccessResponse = (
  model: Type,
  { isArray = false, status = 200, description = '' } = {},
) =>
  applyDecorators(
    ApiExtraModels(SuccessResponse, model),
    ApiResponse({
      status,
      description,
      schema: {
        allOf: [
          { $ref: getSchemaPath(SuccessResponse) },
          {
            properties: {
              data: isArray
                ? { type: 'array', items: { $ref: getSchemaPath(model) } }
                : { $ref: getSchemaPath(model) },
            },
            required: ['data'],
          },
        ],
      },
    }),
  );
