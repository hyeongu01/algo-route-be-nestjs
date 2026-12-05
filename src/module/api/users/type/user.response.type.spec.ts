import type { User } from '@/lib/prisma/generated/client.js';
import { UserResponse } from './user.response.type.js';

describe('UserResponse.fromUser', () => {
  it('공개 필드만 담고 createdAt 은 DateResponse 로 바꾼다', () => {
    const user = {
      id: 'u1',
      email: 'a@b.com',
      name: 'kim',
      picture: null,
      createdAt: new Date('2026-12-05T12:30:00Z'),
      updatedAt: new Date('2026-12-06T00:00:00Z'),
    } satisfies User;

    expect(UserResponse.fromUser(user)).toEqual({
      id: 'u1',
      name: 'kim',
      email: 'a@b.com',
      picture: null,
      createdAt: {
        utc: Date.parse('2026-12-05T12:30:00Z'),
        formatted: '2026-12-05 21:30:00',
      },
    });
  });
});
