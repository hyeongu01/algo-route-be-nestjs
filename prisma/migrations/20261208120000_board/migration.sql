-- CreateTable
CREATE TABLE "board_question" (
    "id" CHAR(26) NOT NULL,
    "problem_id" CHAR(26) NOT NULL,
    "author_id" CHAR(26) NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "spoiler" BOOLEAN NOT NULL DEFAULT false,
    "accepted_answer_id" CHAR(26),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "edited_at" TIMESTAMP(3),
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "board_question_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "board_answer" (
    "id" CHAR(26) NOT NULL,
    "question_id" CHAR(26) NOT NULL,
    "author_id" CHAR(26) NOT NULL,
    "body" TEXT NOT NULL,
    "spoiler" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "edited_at" TIMESTAMP(3),
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "board_answer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "board_question_accepted_answer_id_key" ON "board_question"("accepted_answer_id");

-- CreateIndex
CREATE INDEX "board_question_problem_id_created_at_idx" ON "board_question"("problem_id", "created_at");

-- CreateIndex
CREATE INDEX "board_question_created_at_idx" ON "board_question"("created_at");

-- CreateIndex
CREATE INDEX "board_question_author_id_idx" ON "board_question"("author_id");

-- CreateIndex
CREATE INDEX "board_answer_question_id_created_at_idx" ON "board_answer"("question_id", "created_at");

-- CreateIndex
CREATE INDEX "board_answer_author_id_idx" ON "board_answer"("author_id");

-- AddForeignKey
ALTER TABLE "board_question" ADD CONSTRAINT "board_question_problem_id_fkey" FOREIGN KEY ("problem_id") REFERENCES "problem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_question" ADD CONSTRAINT "board_question_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_question" ADD CONSTRAINT "board_question_accepted_answer_id_fkey" FOREIGN KEY ("accepted_answer_id") REFERENCES "board_answer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_answer" ADD CONSTRAINT "board_answer_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "board_question"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_answer" ADD CONSTRAINT "board_answer_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

