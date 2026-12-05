-- DB 기본 정렬(en_US.utf8, glibc)은 한글을 가나다순으로 정렬하지 못한다.
-- 이름·제목순 정렬에 쓰는 컬럼만 ICU 정렬로 바꾼다 (한글 가나다순, 영문 알파벳순).
-- Prisma 스키마로는 컬럼 정렬을 표현할 수 없어 SQL 로만 둔다.
ALTER TABLE "tag" ALTER COLUMN "name" TYPE TEXT COLLATE "und-x-icu";
ALTER TABLE "problem" ALTER COLUMN "title" TYPE TEXT COLLATE "und-x-icu";
