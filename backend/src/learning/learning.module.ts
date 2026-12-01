import { Module } from '@nestjs/common';
import { LearningStoreService } from './learning-store.service';
import { VideoService } from './video.service';

@Module({
  providers: [LearningStoreService, VideoService],
  exports: [LearningStoreService, VideoService],
})
export class LearningModule {}
