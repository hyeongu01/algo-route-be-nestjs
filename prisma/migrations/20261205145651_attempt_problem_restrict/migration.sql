-- DropForeignKey
ALTER TABLE "attempt" DROP CONSTRAINT "attempt_problem_id_fkey";

-- AddForeignKey
ALTER TABLE "attempt" ADD CONSTRAINT "attempt_problem_id_fkey" FOREIGN KEY ("problem_id") REFERENCES "problem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

