import { NotFoundException } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { AiService } from '../ai/ai.service';
import { Goal } from '../goals/entities/goal.entity';
import { ChatService } from './chat.service';
import { ChatMessage } from './entities/chat-message.entity';

describe('ChatService', () => {
  const goal = {
    goal_id: 4,
    title: 'Aprender Python',
    user_description: 'Aprender fundamentos y practicar.',
    status: 'active',
  } as Goal;
  const stage = {
    name: 'Fundamentos',
    description: 'Sintaxis inicial',
    sort_order: 1,
    total_activities: 2,
    completed_activities: 1,
    open_activities: 1,
  };
  const chatRepository = {
    find: jest.fn(),
  };
  const goalRepository = {
    findOne: jest.fn(),
  };
  const transactionRepository = {
    create: jest.fn((message) => message),
    save: jest.fn(),
  };
  const manager = {
    getRepository: jest.fn(() => transactionRepository),
  };
  const dataSource = {
    query: jest.fn(),
    transaction: jest.fn((callback) => callback(manager)),
  };
  const aiService = {
    generateGoalChatResponse: jest.fn(),
  };

  let service: ChatService;

  beforeEach(() => {
    jest.clearAllMocks();
    goalRepository.findOne.mockResolvedValue(goal);
    chatRepository.find.mockResolvedValue([]);
    aiService.generateGoalChatResponse.mockResolvedValue(
      'Completa primero la práctica pendiente.',
    );
    dataSource.query.mockImplementation((sql: string) => {
      if (sql.includes('v_goal_overview')) return Promise.resolve([{ progress_percentage: 50 }]);
      if (sql.includes('v_goal_pace')) return Promise.resolve([{ pace_status: 'on_track' }]);
      if (sql.includes('FROM "STAGE"')) return Promise.resolve([stage]);
      if (sql.includes('v_activity_current_schedule')) return Promise.resolve([
        { stage_name: 'Fundamentos', title: 'Practicar variables', status: 'pending' },
      ]);
      if (sql.includes('v_activity_difficulty')) return Promise.resolve([]);
      if (sql.includes('v_goal_weak_topics')) return Promise.resolve([]);
      throw new Error(`Consulta de contexto inesperada: ${sql}`);
    });
    transactionRepository.save.mockImplementation(async (message) => ({
      ...message,
      id: transactionRepository.save.mock.calls.length,
      created_at: new Date(),
    }));

    service = new ChatService(
      chatRepository as unknown as Repository<ChatMessage>,
      goalRepository as unknown as Repository<Goal>,
      dataSource as unknown as DataSource,
      aiService as unknown as AiService,
    );
  });

  it('rejects history access when the goal is not owned by the user', async () => {
    goalRepository.findOne.mockResolvedValue(null);

    await expect(service.getMessages(4, 9)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(chatRepository.find).not.toHaveBeenCalled();
  });

  it('builds goal context and atomically saves the user/assistant pair', async () => {
    chatRepository.find.mockResolvedValue([
      { role: 'assistant', content: 'Respuesta anterior' },
      { role: 'user', content: 'Pregunta anterior' },
    ]);

    const result = await service.sendMessage(4, 9, {
      message: '¿Qué hago ahora?',
    });

    expect(aiService.generateGoalChatResponse).toHaveBeenCalledWith(
      expect.objectContaining({
        goal: expect.objectContaining({ title: 'Aprender Python' }),
        current_stage: stage,
        overview: { progress_percentage: 50 },
        pace: { pace_status: 'on_track' },
      }),
      [
        { role: 'user', content: 'Pregunta anterior' },
        { role: 'assistant', content: 'Respuesta anterior' },
      ],
      '¿Qué hago ahora?',
    );
    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(transactionRepository.save).toHaveBeenCalledTimes(2);
    expect(result.userMessage).toMatchObject({
      goal_id: 4,
      user_id: 9,
      role: 'user',
      content: '¿Qué hago ahora?',
    });
    expect(result.assistantMessage).toMatchObject({
      goal_id: 4,
      user_id: 9,
      role: 'assistant',
      content: 'Completa primero la práctica pendiente.',
    });
  });
});
