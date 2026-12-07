import { Module } from '@nestjs/common';
import { BoardController } from './board.controller.js';
import { BoardService } from './board.service.js';
import { MyBoardController } from './my-board.controller.js';

/** 문제 Q&A 게시판 (/api/v1/problems/{platform}/{externalId}/questions, /questions, /answers) */
@Module({
  controllers: [BoardController, MyBoardController],
  providers: [BoardService],
})
export class BoardModule {}
