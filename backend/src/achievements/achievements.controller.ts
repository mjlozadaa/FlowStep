import { Body, Controller, Get, HttpCode, HttpStatus, Post, Request, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AchievementsService } from './achievements.service';
import { MarkAchievementsSeenDto } from './dto/mark-seen.dto';

@ApiTags('Rachas y logros')
@ApiBearerAuth('JWT-auth')
@Controller('achievements')
@UseGuards(JwtAuthGuard)
export class AchievementsController {
  constructor(private readonly achievementsService: AchievementsService) {}

  @Get()
  @ApiOperation({
    summary: 'Catálogo de insignias con lo ganado y el avance del usuario (HU-61)',
  })
  getAchievements(@Request() req: any) {
    return this.achievementsService.getAchievements(req.user.userId);
  }

  @Get('streak')
  @ApiOperation({
    summary: 'Racha actual, mejor racha, semana en curso y siguiente hito (HU-56, HU-57, HU-60, HU-62)',
  })
  getStreak(@Request() req: any) {
    return this.achievementsService.getStreak(req.user.userId);
  }

  @Get('unseen')
  @ApiOperation({
    summary: 'Insignias ganadas que todavía no se celebraron (HU-58, HU-59)',
  })
  getUnseen(@Request() req: any) {
    return this.achievementsService.getUnseen(req.user.userId);
  }

  @Post('seen')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Marcar insignias propias como ya celebradas' })
  markSeen(@Request() req: any, @Body() dto: MarkAchievementsSeenDto) {
    return this.achievementsService.markSeen(req.user.userId, dto.ids);
  }
}
