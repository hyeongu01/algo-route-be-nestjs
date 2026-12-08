export const CONSUME_SCRIPT = `
local used = redis.call('HINCRBY', KEYS[1], ARGV[1], 1)
redis.call('EXPIRE', KEYS[1], ARGV[3], 'NX')
if used > tonumber(ARGV[2]) then
  redis.call('HINCRBY', KEYS[1], ARGV[1], -1)
  return 0
end
return 1
`;

export const REFUND_SCRIPT = `
local used = tonumber(redis.call('HGET', KEYS[1], ARGV[1])) or 0
if used <= 0 then return 0 end
return redis.call('HINCRBY', KEYS[1], ARGV[1], -1)
`;
