// CMS 관리자 인증 앱(TOTP) 비밀값을 만든다.
//   node scripts/admin-totp.mjs admin@example.com
// 출력된 ADMIN_TOTP_SECRET 을 .env 에 넣고, 인증 앱(Google Authenticator 등)에
// "설정 키 입력"으로 같은 값을 등록하거나 otpauth URI 를 QR 로 만들어 스캔한다.
// 비밀값은 다른 곳(온라인 QR 생성기, 채팅 등)에 붙여넣지 않는다.
import { randomBytes } from 'node:crypto';

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const email = process.argv[2];
if (!email) {
  console.error('사용법: node scripts/admin-totp.mjs <ADMIN_EMAIL>');
  process.exit(1);
}

// 160비트 (RFC 4226 권장) → base32 32자
const bytes = randomBytes(20);
let bits = 0;
let value = 0;
let secret = '';
for (const byte of bytes) {
  value = (value << 8) | byte;
  bits += 8;
  while (bits >= 5) {
    secret += BASE32[(value >>> (bits - 5)) & 31];
    bits -= 5;
  }
}

const issuer = 'algo-route CMS';
const label = encodeURIComponent(`${issuer}:${email}`);
const uri = `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;

console.log(`ADMIN_EMAIL=${email}`);
console.log(`ADMIN_TOTP_SECRET=${secret}`);
console.log();
console.log('인증 앱에 "설정 키 입력"으로 등록: 계정 이름은 자유, 키는 위 ADMIN_TOTP_SECRET, 유형은 시간 기준');
console.log(`QR 로 등록하려면 이 URI 를 로컬에서 QR 로 만든다: ${uri}`);
