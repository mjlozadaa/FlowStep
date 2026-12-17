import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Goal } from '../../goals/entities/goal.entity';
import { User } from '../../users/entities/user.entity';

export type ChatMessageRole = 'user' | 'assistant';

@Entity('CHAT_MESSAGE')
@Index('idx_chat_message_goal_created_at', ['goal_id', 'created_at'])
@Check('chk_chat_message_role', `"role" IN ('user', 'assistant')`)
@Check('chk_chat_message_content_nonempty', 'length(btrim("content")) > 0')
export class ChatMessage {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'goal_id', type: 'integer' })
  goal_id: number;

  @ManyToOne(() => Goal, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'goal_id' })
  goal: Goal;

  @Column({ name: 'user_id', type: 'integer' })
  user_id: number;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'varchar', length: 9 })
  role: ChatMessageRole;

  @Column({ type: 'text' })
  content: string;

  @CreateDateColumn({ type: 'timestamp' })
  created_at: Date;
}
