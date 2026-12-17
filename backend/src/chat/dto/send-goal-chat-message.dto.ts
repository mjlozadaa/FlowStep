import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';

export class SendGoalChatMessageDto {
  @ApiProperty({
    description: 'Mensaje para Flow sobre esta meta',
    example: 'Me estoy atrasando con la etapa actual. ¿Qué debería priorizar?',
    maxLength: 800,
  })
  @IsString({ message: 'El mensaje debe ser texto' })
  @IsNotEmpty({ message: 'El mensaje es obligatorio' })
  @Matches(/\S/, { message: 'El mensaje no puede contener solo espacios' })
  @MaxLength(800, { message: 'El mensaje no puede superar los 800 caracteres' })
  message: string;
}
