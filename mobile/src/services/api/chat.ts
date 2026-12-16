import { ApiResponseError, apiRequest } from '@/services/api/client';

export type GoalChatMessageRole = 'user' | 'assistant';

export interface GoalChatMessage {
  id: number;
  goal_id: number;
  user_id: number;
  role: GoalChatMessageRole;
  content: string;
  created_at: string;
}

export interface SendGoalChatMessageResponse {
  userMessage: GoalChatMessage;
  assistantMessage: GoalChatMessage;
}

function isGoalChatMessage(value: unknown): value is GoalChatMessage {
  return (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    typeof value.id === 'number' &&
    Number.isSafeInteger(value.id) &&
    'goal_id' in value &&
    typeof value.goal_id === 'number' &&
    Number.isSafeInteger(value.goal_id) &&
    'user_id' in value &&
    typeof value.user_id === 'number' &&
    Number.isSafeInteger(value.user_id) &&
    'role' in value &&
    (value.role === 'user' || value.role === 'assistant') &&
    'content' in value &&
    typeof value.content === 'string' &&
    'created_at' in value &&
    typeof value.created_at === 'string'
  );
}

export async function getGoalChatMessages(
  goalId: number,
  token: string,
  signal?: AbortSignal,
): Promise<GoalChatMessage[]> {
  const response = await apiRequest<unknown>(
    `/goals/${goalId}/chat/messages`,
    { token, signal },
  );

  if (!Array.isArray(response) || !response.every(isGoalChatMessage)) {
    throw new ApiResponseError(
      'El historial del chat no tiene el formato esperado.',
    );
  }

  return response;
}

export async function sendGoalChatMessage(
  goalId: number,
  token: string,
  message: string,
  signal?: AbortSignal,
): Promise<SendGoalChatMessageResponse> {
  const response = await apiRequest<unknown>(
    `/goals/${goalId}/chat/messages`,
    {
      method: 'POST',
      token,
      signal,
      body: JSON.stringify({ message }),
    },
  );

  const userMessage =
    typeof response === 'object' && response !== null && 'userMessage' in response
      ? response.userMessage
      : null;
  const assistantMessage =
    typeof response === 'object' &&
    response !== null &&
    'assistantMessage' in response
      ? response.assistantMessage
      : null;

  if (
    !isGoalChatMessage(userMessage) ||
    userMessage.role !== 'user' ||
    !isGoalChatMessage(assistantMessage) ||
    assistantMessage.role !== 'assistant'
  ) {
    throw new ApiResponseError(
      'La respuesta del chat no tiene el formato esperado.',
    );
  }

  return { userMessage, assistantMessage };
}
