import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { AiService } from './ai.service';

describe('AiService', () => {
  let service: AiService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AiService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn().mockReturnValue('mock-api-key'),
          },
        },
      ],
    }).compile();

    service = module.get<AiService>(AiService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should use the goal context and return the generated chat response', async () => {
    const generateContent = jest
      .spyOn((service as any).ai.models, 'generateContent')
      .mockResolvedValue({ text: '  Avanza con la actividad pendiente.  ' });
    const context = {
      goal: { title: 'Aprender Python', description: 'Practicar', status: 'active' },
      overview: { progress_percentage: 40 },
      pace: { pace_status: 'behind' },
      current_stage: { name: 'Fundamentos' },
      stages: [],
      activities: [],
      difficulties: [],
      weak_topics: [],
    };

    const response = await service.generateGoalChatResponse(
      context,
      [{ role: 'user', content: '¿Cómo voy?' }],
      '¿Qué debería hacer?',
    );

    expect(response).toBe('Avanza con la actividad pendiente.');
    expect(generateContent).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'gemini-flash-lite-latest',
        config: expect.objectContaining({
          abortSignal: expect.any(AbortSignal),
          systemInstruction: expect.stringContaining('tutor educativo'),
        }),
        contents: expect.stringContaining('Fundamentos'),
      }),
    );
  });

  it('should log external failures without exposing the error and return a useful fallback', async () => {
    jest
      .spyOn((service as any).ai.models, 'generateContent')
      .mockRejectedValue(new Error('secret api key'));
    const errorLog = jest.spyOn(console, 'error').mockImplementation(() => {});
    const context = {
      goal: { title: 'Aprender Python', description: 'Practicar', status: 'active' },
      overview: { progress_percentage: 40 },
      pace: null,
      current_stage: null,
      stages: [],
      activities: [{ title: 'Practicar variables', status: 'pending' }],
      difficulties: [],
      weak_topics: [],
    };

    const response = await service.generateGoalChatResponse(context, [], '¿Qué sigue?');

    expect(response).toContain('Practicar variables');
    expect(response).toContain('40%');
    expect(errorLog).toHaveBeenCalledWith(
      'Falló la respuesta de Gemini para el chat de metas',
      { errorName: 'Error' },
    );
    errorLog.mockRestore();
  });

  it('should classify quiz questions with the goal topic names (HU-41)', async () => {
    const callGemini = jest.spyOn(service as any, 'callGeminiJson').mockResolvedValue([
      { id: 1, category: 'estructuras de control ', question: 'Uno', options: [] },
      { id: 2, category: 'Otro asunto', question: 'Dos', options: [] },
    ]);

    const quiz = await service.generateEvaluationQuiz(1, 'Python', [], undefined, ['Estructuras de Control']);

    expect(quiz.map((q) => q.category)).toEqual(['Estructuras de Control', 'Otro asunto']);
    expect(callGemini.mock.calls[0][0]).toContain('["Estructuras de Control"]');
  });

  it('should calculate quiz scores from selected options, not client grading flags', () => {
    const questions = [
      {
        id: 1,
        category: 'Fundamentos',
        question: 'Pregunta 1',
        options: [
          { key: 'A', text: 'Correcta', isCorrect: true },
          { key: 'B', text: 'Incorrecta', isCorrect: false },
        ],
        explanation: '',
      },
      {
        id: 2,
        category: 'Práctica',
        question: 'Pregunta 2',
        options: [
          { key: 'A', text: 'Incorrecta', isCorrect: false },
          { key: 'B', text: 'Correcta', isCorrect: true },
        ],
        explanation: '',
      },
    ];
    const answers = [
      { question_id: 1, selected_option: 'B', is_correct: true },
      { question_id: 2, selected_option: 'B', is_correct: false },
    ];

    expect(service.evaluateQuizAnswers(questions, answers)).toEqual({
      score: 1,
      total_questions: 2,
      percentage: 50,
      weak_topics: ['Fundamentos'],
      reinforcement_recommendations: [
        {
          topic: 'Fundamentos',
          suggested_title: 'Refuerzo guiado: Fundamentos',
          estimated_minutes: 30,
        },
      ],
      question_results: [
        {
          question_id: 1,
          question: 'Pregunta 1',
          category: 'Fundamentos',
          selected_option: 'B',
          correct_option: 'A',
          is_correct: false,
          explanation: '',
        },
        {
          question_id: 2,
          question: 'Pregunta 2',
          category: 'Práctica',
          selected_option: 'B',
          correct_option: 'B',
          is_correct: true,
          explanation: '',
        },
      ],
    });
  });
});
