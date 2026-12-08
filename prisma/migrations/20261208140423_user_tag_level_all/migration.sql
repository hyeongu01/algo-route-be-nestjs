-- 전체 숙련도를 tag_id = '00000000000000000000000000'(ALL) 행으로 같은 테이블에 둔다.
-- ALL 은 실제 태그가 아니라서 tag 외래 키를 없앤다. 태그를 지울 때는 CMS 가 그 태그의 행을 함께 지운다.
-- 기존 사용자는 ALL 행이 없으므로 다음 조회·기록 때 전체 기록으로 다시 만들어진다.

-- DropForeignKey
ALTER TABLE "user_tag_level" DROP CONSTRAINT "user_tag_level_tag_id_fkey";
