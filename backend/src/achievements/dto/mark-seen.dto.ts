import { ArrayMaxSize, ArrayNotEmpty, IsArray, IsInt, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class MarkAchievementsSeenDto {
  @ApiProperty({
    description: 'IDs de las insignias ganadas (user_achievement_id) que ya se mostraron al usuario',
    example: [12, 13],
    type: [Number],
  })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(200)
  @IsInt({ each: true })
  @Min(1, { each: true })
  ids: number[];
}
