import { Module } from '@nestjs/common';
import {
  MyRankingController,
  RankingsController,
} from './rankings.controller.js';
import { RankingsService } from './rankings.service.js';

/** 랭킹 (/api/v1/rankings) */
@Module({
  controllers: [RankingsController, MyRankingController],
  providers: [RankingsService],
})
export class RankingsModule {}
