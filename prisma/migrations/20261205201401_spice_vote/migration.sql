-- CreateEnum
CREATE TYPE "SpiceVoteValue" AS ENUM ('easier', 'fit', 'harder');

-- CreateTable
CREATE TABLE "spice_vote" (
    "user_id" CHAR(26) NOT NULL,
    "problem_id" CHAR(26) NOT NULL,
    "vote" "SpiceVoteValue" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "spice_vote_pkey" PRIMARY KEY ("user_id","problem_id")
);

-- CreateIndex
CREATE INDEX "spice_vote_problem_id_idx" ON "spice_vote"("problem_id");

-- AddForeignKey
ALTER TABLE "spice_vote" ADD CONSTRAINT "spice_vote_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "spice_vote" ADD CONSTRAINT "spice_vote_problem_id_fkey" FOREIGN KEY ("problem_id") REFERENCES "problem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
