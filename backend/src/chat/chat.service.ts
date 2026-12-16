import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import {
  AiService,
  GoalChatContext,
  GoalChatHistoryMessage,
  GoalChatStageContext,
} from '../ai/ai.service';
import { Goal } from '../goals/entities/goal.entity';
import { ChatMessage } from './entities/chat-message.entity';
import { SendGoalChatMessageDto } from './dto/send-goal-chat-message.dto';

@Injectable()
export class ChatService {
  constructor(
    @InjectRepository(ChatMessage)
    private readonly chatMessagesRepository: Repository<ChatMessage>,
    @InjectRepository(Goal)
    private readonly goalsRepository: Repository<Goal>,
    private readonly dataSource: DataSource,
    private readonly aiService: AiService,
  ) {}

  async getMessages(goalId: number, userId: number): Promise<ChatMessage[]> {
    await this.findOwnedGoal(goalId, userId);

    return this.chatMessagesRepository.find({
      where: { goal_id: goalId, user_id: userId },
      order: { created_at: 'ASC', id: 'ASC' },
    });
  }

  async sendMessage(
    goalId: number,
    userId: number,
    dto: SendGoalChatMessageDto,
  ): Promise<{ userMessage: ChatMessage; assistantMessage: ChatMessage }> {
    const goal = await this.findOwnedGoal(goalId, userId);
    const context = await this.getGoalContext(goal, userId);
    const previousMessages = await this.chatMessagesRepository.find({
      where: { goal_id: goalId, user_id: userId },
      order: { created_at: 'DESC', id: 'DESC' },
      take: 12,
    });
    const history: GoalChatHistoryMessage[] = previousMessages
      .reverse()
      .map(({ role, content }) => ({ role, content }));

    const response = await this.aiService.generateGoalChatResponse(
      context,
      history,
      dto.message,
    );

    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(ChatMessage);
      const userMessage = await repository.save(
        repository.create({
          goal_id: goalId,
          user_id: userId,
          role: 'user',
          content: dto.message,
        }),
      );
      const assistantMessage = await repository.save(
        repository.create({
          goal_id: goalId,
          user_id: userId,
          role: 'assistant',
          content: response,
        }),
      );

      return { userMessage, assistantMessage };
    });
  }

  private async findOwnedGoal(goalId: number, userId: number): Promise<Goal> {
    const goal = await this.goalsRepository.findOne({
      where: { goal_id: goalId, user_id: userId },
    });

    if (!goal) {
      throw new NotFoundException(`Objetivo con ID ${goalId} no encontrado`);
    }

    return goal;
  }

  private async getGoalContext(
    goal: Goal,
    userId: number,
  ): Promise<GoalChatContext> {
    const [overviewRows, paceRows, stages, activities, difficulties, weakTopics] =
      await Promise.all([
        this.dataSource.query(
          'SELECT * FROM v_goal_overview WHERE goal_id = $1 AND user_id = $2',
          [goal.goal_id, userId],
        ),
        this.dataSource.query(
          'SELECT * FROM v_goal_pace WHERE goal_id = $1 AND user_id = $2',
          [goal.goal_id, userId],
        ),
        this.dataSource.query<GoalChatStageContext[]>(
          `SELECT s.name, LEFT(s.description, 300) AS description, s.sort_order,
                  COUNT(a.activity_id)::integer AS total_activities,
                  COUNT(a.activity_id) FILTER (WHERE a.status = 'completed')::integer AS completed_activities,
                  COUNT(a.activity_id) FILTER (WHERE a.status IN ('pending', 'in_progress'))::integer AS open_activities
           FROM "STAGE" s
           LEFT JOIN "ACTIVITY" a
             ON a.stage_id = s.stage_id AND a.deleted_at IS NULL
           WHERE s.goal_id = $1
           GROUP BY s.stage_id
           ORDER BY s.sort_order
           LIMIT 12`,
          [goal.goal_id],
        ),
        this.dataSource.query(
          `SELECT s.name AS stage_name, a.title, a.status, a.estimated_minutes,
                  sc.scheduled_date, a.completed_at
           FROM "ACTIVITY" a
           JOIN "STAGE" s ON s.stage_id = a.stage_id
           LEFT JOIN v_activity_current_schedule sc ON sc.activity_id = a.activity_id
           WHERE s.goal_id = $1 AND a.deleted_at IS NULL
             AND a.status IN ('pending', 'in_progress', 'completed')
           ORDER BY
             CASE WHEN a.status IN ('pending', 'in_progress') THEN 0 ELSE 1 END,
             CASE WHEN a.status = 'completed' THEN a.completed_at END DESC NULLS LAST,
             s.sort_order, a.sort_order
           LIMIT 14`,
          [goal.goal_id],
        ),
        this.dataSource.query(
          `SELECT activity_title, avg_difficulty, max_difficulty,
                  LEFT(latest_note, 400) AS latest_note,
                  LEFT(latest_miss, 400) AS latest_miss,
                  needs_support, last_reported_at
           FROM v_activity_difficulty
           WHERE goal_id = $1 AND user_id = $2
           ORDER BY last_reported_at DESC NULLS LAST
           LIMIT 5`,
          [goal.goal_id, userId],
        ),
        this.dataSource.query(
          `SELECT topic_name, percentage, total_questions, correct_answers,
                  has_pending_reinforcement
           FROM v_goal_weak_topics
           WHERE goal_id = $1 AND user_id = $2
           ORDER BY percentage ASC, topic_name
           LIMIT 8`,
          [goal.goal_id, userId],
        ),
      ]);

    const currentStage =
      stages.find((stage) => Number(stage.open_activities) > 0) ??
      stages[stages.length - 1] ??
      null;

    return {
      goal: {
        title: goal.title,
        description: goal.user_description.slice(0, 800),
        status: goal.status,
      },
      overview: overviewRows[0] ?? null,
      pace: paceRows[0] ?? null,
      current_stage: currentStage,
      stages,
      activities,
      difficulties,
      weak_topics: weakTopics,
    };
  }
}
