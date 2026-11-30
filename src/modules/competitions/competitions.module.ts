import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Competition, CompetitionEntry, CompetitionSquad, Player } from '../../database/entities';
import { PlayerDeskModule } from '../player-desk/player-desk.module';
import { CompetitionsController } from './competitions.controller';
import { CompetitionsService } from './competitions.service';

@Module({
  imports: [TypeOrmModule.forFeature([Competition, CompetitionSquad, CompetitionEntry, Player]), PlayerDeskModule],
  controllers: [CompetitionsController],
  providers: [CompetitionsService],
  exports: [CompetitionsService],
})
export class CompetitionsModule {}
