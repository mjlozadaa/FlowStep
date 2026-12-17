import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { SendGoalChatMessageDto } from './dto/send-goal-chat-message.dto';
import { ChatService } from './chat.service';

interface AuthenticatedRequest {
  user: {
    userId: number;
  };
}

@ApiTags('Chat con Flow')
@ApiBearerAuth('JWT-auth')
@Controller('goals/:goalId/chat/messages')
@UseGuards(JwtAuthGuard)
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Get()
  @ApiOperation({ summary: 'Obtener el historial del chat de una meta' })
  @ApiParam({ name: 'goalId', type: Number })
  getMessages(
    @Request() req: AuthenticatedRequest,
    @Param('goalId', ParseIntPipe) goalId: number,
  ) {
    return this.chatService.getMessages(goalId, req.user.userId);
  }

  @Post()
  @ApiOperation({ summary: 'Enviar un mensaje a Flow sobre una meta' })
  @ApiParam({ name: 'goalId', type: Number })
  sendMessage(
    @Request() req: AuthenticatedRequest,
    @Param('goalId', ParseIntPipe) goalId: number,
    @Body() dto: SendGoalChatMessageDto,
  ) {
    return this.chatService.sendMessage(goalId, req.user.userId, dto);
  }
}
