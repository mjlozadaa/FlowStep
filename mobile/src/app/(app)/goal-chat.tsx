import { Feather } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FlowMascotAvatar } from '@/components/features/FlowMascotAvatar';
import { BackButton } from '@/components/ui/BackButton';
import { Screen } from '@/components/ui/Screen';
import {
  BorderRadius,
  Colors,
  FontSizes,
  FontWeights,
  MaxContentWidth,
  Spacing,
} from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import {
  getGoalChatMessages,
  sendGoalChatMessage,
  type GoalChatMessage,
} from '@/services/api/chat';
import { getGoalById, type CreatedGoal } from '@/services/api/goals';

const MAX_MESSAGE_LENGTH = 800;
const HISTORY_TIMEOUT_MS = 20_000;
const SEND_TIMEOUT_MS = 35_000;

const SUGGESTIONS = [
  '¿Cómo va mi ritmo?',
  '¿Qué priorizo hoy?',
  '¿Qué temas debo reforzar?',
  '¿Cómo supero esta dificultad?',
];

function createTimedRequest(timeoutMs: number) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  return {
    signal: controller.signal,
    abort: () => controller.abort(),
    clearTimeout: () => clearTimeout(timer),
  };
}

function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    error.name === 'AbortError'
  );
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (isAbortError(error)) {
    return 'La solicitud tardó demasiado. Revisa tu conexión e inténtalo de nuevo.';
  }
  return error instanceof Error ? error.message : fallback;
}

function renderFlowMessage(content: string): ReactNode[] {
  return content.split(/(\*\*[^*]+\*\*)/g).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <Text key={index} style={{ fontWeight: '700' }}>
          {part.slice(2, -2)}
        </Text>
      );
    }

    const cleanPart = part.replace(/\*/g, '');
    return cleanPart ? <Text key={index}>{cleanPart}</Text> : null;
  });
}

export default function GoalChatScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ goalId?: string | string[] }>();
  const { token } = useAuth();
  const goalIdParam = Array.isArray(params.goalId)
    ? params.goalId[0]
    : params.goalId;
  const parsedGoalId = /^\d+$/.test(goalIdParam ?? '')
    ? Number(goalIdParam)
    : null;
  const goalId =
    parsedGoalId !== null &&
    Number.isSafeInteger(parsedGoalId) &&
    parsedGoalId > 0
      ? parsedGoalId
      : null;

  const [goal, setGoal] = useState<CreatedGoal | null>(null);
  const [messages, setMessages] = useState<GoalChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(Boolean(goalId));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);
  const messageListRef = useRef<ScrollViewInstance | null>(null);
  const activeSendRef = useRef<ReturnType<typeof createTimedRequest> | null>(
    null,
  );
  const activeLoadCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const showEvent =
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent =
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSubscription = Keyboard.addListener(showEvent, () =>
      setIsKeyboardVisible(true),
    );
    const hideSubscription = Keyboard.addListener(hideEvent, () =>
      setIsKeyboardVisible(false),
    );

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, []);

  const loadConversation = useCallback(() => {
    activeLoadCleanupRef.current?.();
    if (!goalId) {
      setIsLoading(false);
      return;
    }
    if (!token) {
      setIsLoading(false);
      setLoadError('Inicia sesión para abrir el chat de tu meta.');
      return;
    }

    let active = true;
    const goalRequest = createTimedRequest(HISTORY_TIMEOUT_MS);
    const historyRequest = createTimedRequest(HISTORY_TIMEOUT_MS);
    const cleanup = () => {
      active = false;
      goalRequest.abort();
      historyRequest.abort();
      goalRequest.clearTimeout();
      historyRequest.clearTimeout();
      if (activeLoadCleanupRef.current === cleanup) {
        activeLoadCleanupRef.current = null;
      }
    };
    activeLoadCleanupRef.current = cleanup;
    setIsLoading(true);
    setLoadError(null);

    getGoalById(goalId, token, goalRequest.signal)
      .then((loadedGoal) => {
        if (active) setGoal(loadedGoal);
      })
      .catch(() => {
        if (active) setGoal(null);
      })
      .finally(goalRequest.clearTimeout);

    getGoalChatMessages(goalId, token, historyRequest.signal)
      .then((loadedMessages) => {
        if (active) setMessages(loadedMessages);
      })
      .catch((error: unknown) => {
        if (active) {
          setLoadError(
            getErrorMessage(error, 'No se pudo cargar el historial del chat.'),
          );
        }
      })
      .finally(() => {
        historyRequest.clearTimeout();
        if (active) setIsLoading(false);
      });
  }, [goalId, token]);

  useFocusEffect(
    useCallback(() => {
      loadConversation();
      return () => {
        activeLoadCleanupRef.current?.();
        const sendRequest = activeSendRef.current;
        if (sendRequest) {
          sendRequest.abort();
          sendRequest.clearTimeout();
          activeSendRef.current = null;
          setIsSending(false);
        }
      };
    }, [loadConversation]),
  );

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else if (goalId) {
      router.replace({
        pathname: '/goal-plan',
        params: { goalId: String(goalId) },
      } as any);
    } else {
      router.replace('/(tabs)/home' as any);
    }
  }, [goalId]);

  const handleSend = useCallback(async () => {
    const message = draft.trim();
    if (
      !goalId ||
      !token ||
      !message ||
      message.length > MAX_MESSAGE_LENGTH ||
      isSending
    ) {
      return;
    }

    const request = createTimedRequest(SEND_TIMEOUT_MS);
    const optimisticId = -Date.now();
    const optimisticMessage: GoalChatMessage = {
      id: optimisticId,
      goal_id: goalId,
      user_id: 0,
      role: 'user',
      content: message,
      created_at: new Date().toISOString(),
    };
    activeSendRef.current = request;
    setIsSending(true);
    setSendError(null);
    setMessages((currentMessages) => [...currentMessages, optimisticMessage]);
    setDraft('');
    requestAnimationFrame(() => {
      messageListRef.current?.scrollToEnd({ animated: true });
    });

    try {
      const result = await sendGoalChatMessage(
        goalId,
        token,
        message,
        request.signal,
      );
      setMessages((currentMessages) => [
        ...currentMessages.filter((item) => item.id !== optimisticId),
        result.userMessage,
        result.assistantMessage,
      ]);
    } catch (error) {
      if (activeSendRef.current === request) {
        setMessages((currentMessages) =>
          currentMessages.filter((item) => item.id !== optimisticId),
        );
        setDraft(message);
        setSendError(
          getErrorMessage(error, 'No se pudo enviar el mensaje. Inténtalo otra vez.'),
        );
      }
    } finally {
      request.clearTimeout();
      if (activeSendRef.current === request) {
        activeSendRef.current = null;
        setIsSending(false);
      }
    }
  }, [draft, goalId, isSending, token]);

  const handleSuggestion = (suggestion: string) => {
    setDraft(suggestion);
    setSendError(null);
  };

  const handleContentSizeChange = () => {
    messageListRef.current?.scrollToEnd({ animated: true });
  };

  const handleRetry = loadConversation;
  const currentStage = goal?.stages?.find((stage) =>
    stage.activities?.some(
      (activity) =>
        activity.status === 'pending' || activity.status === 'in_progress',
    ),
  );
  const goalStatusLabel: Record<string, string> = {
    active: 'Activa',
    paused: 'En pausa',
    completed: 'Completada',
    archived: 'Archivada',
  };
  const goalContextDetail =
    currentStage?.name ??
    (goal?.status ? goalStatusLabel[goal.status] : undefined);
  const invalidGoalMessage =
    'No se pudo identificar la meta. Vuelve al plan y abre el chat desde allí.';

  return (
    <Screen
      style={styles.screen}
      contentContainerStyle={
        Platform.OS === 'android' && isKeyboardVisible
          ? styles.screenContentKeyboardVisible
          : styles.screenContent
      }
    >
      <KeyboardAvoidingView
        style={styles.keyboardAvoidingView}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
      >
        <View style={styles.container}>
          <View style={styles.header}>
            <BackButton onPress={handleBack} />
            <View style={styles.headerTitleContainer}>
              <Text style={styles.headerEyebrow}>ACOMPAÑAMIENTO PERSONAL</Text>
              <Text style={styles.headerTitle}>Chat con Flow</Text>
            </View>
            <View style={styles.avatar}>
              <FlowMascotAvatar />
            </View>
          </View>

          <View style={styles.goalContextCard}>
            <View style={styles.goalIcon}>
              <Feather name="target" size={18} color={Colors.light.primary} />
            </View>
            <View style={styles.goalTextContainer}>
              <Text style={styles.goalLabel}>SOBRE TU META</Text>
              <Text style={styles.goalTitle} numberOfLines={1}>
                {goal?.title ?? 'Tu meta'}
                {goalContextDetail ? (
                  <Text style={styles.goalContextDetail}>
                    {' · '}
                    {goalContextDetail}
                  </Text>
                ) : null}
              </Text>
            </View>
          </View>

          <Text style={styles.suggestionsLabel}>PREGUNTA SOBRE...</Text>
          <View style={styles.suggestions}>
            {SUGGESTIONS.map((suggestion) => (
              <TouchableOpacity
                key={suggestion}
                style={styles.suggestionChip}
                onPress={() => handleSuggestion(suggestion)}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel={`Escribir: ${suggestion}`}
              >
                <Text style={styles.suggestionText}>{suggestion}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <ScrollView
            ref={messageListRef}
            style={styles.messageList}
            contentContainerStyle={styles.messageListContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            onContentSizeChange={handleContentSizeChange}
          >
            {!goalId ? (
              <View style={styles.stateCard}>
                <Feather name="alert-circle" size={26} color={Colors.light.error} />
                <Text style={styles.stateText}>{invalidGoalMessage}</Text>
              </View>
            ) : isLoading ? (
              <View style={styles.stateCard}>
                <ActivityIndicator size="large" color={Colors.light.primary} />
                <Text style={styles.stateText}>Cargando la conversación...</Text>
              </View>
            ) : loadError ? (
              <View style={styles.stateCard}>
                <Feather name="wifi-off" size={26} color={Colors.light.error} />
                <Text style={styles.stateText}>{loadError}</Text>
                <TouchableOpacity
                  style={styles.retryButton}
                  onPress={handleRetry}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                >
                  <Text style={styles.retryButtonText}>Reintentar</Text>
                </TouchableOpacity>
              </View>
            ) : messages.length === 0 && !isSending ? (
              <View style={styles.stateCard}>
                <View style={styles.emptyIcon}>
                  <Feather
                    name="message-circle"
                    size={22}
                    color={Colors.light.primary}
                  />
                </View>
                <Text style={styles.emptyTitle}>Empieza la conversación</Text>
                <Text style={styles.stateText}>
                  Pregúntale a Flow cómo avanzar en tu meta. Conoce tu ritmo,
                  dificultades y temas por reforzar.
                </Text>
              </View>
            ) : (
              <>
                {messages.map((message) => (
                  <View
                    key={`${message.id}-${message.role}`}
                    style={[
                      styles.messageRow,
                      message.role === 'user' && styles.userMessageRow,
                    ]}
                  >
                    {message.role === 'assistant' ? (
                      <View style={styles.flowMessageIcon}>
                        <FlowMascotAvatar size={32} />
                      </View>
                    ) : null}
                    <View
                      style={[
                        styles.messageBubble,
                        message.role === 'user'
                          ? styles.userMessageBubble
                          : styles.flowMessageBubble,
                      ]}
                    >
                      {message.role === 'assistant' ? (
                        <Text style={styles.messageAuthor}>FLOW</Text>
                      ) : null}
                      <Text
                        style={[
                          styles.messageText,
                          message.role === 'user' && styles.userMessageText,
                        ]}
                      >
                        {message.role === 'assistant'
                          ? renderFlowMessage(message.content)
                          : message.content}
                      </Text>
                    </View>
                  </View>
                ))}
                {isSending ? (
                  <View style={styles.messageRow}>
                    <View style={styles.flowMessageIcon}>
                      <FlowMascotAvatar size={32} />
                    </View>
                    <View style={[styles.messageBubble, styles.flowMessageBubble]}>
                      <Text style={styles.messageAuthor}>FLOW</Text>
                      <View style={styles.thinkingRow}>
                        <ActivityIndicator
                          size="small"
                          color={Colors.light.primary}
                        />
                        <Text style={styles.thinkingText}>
                          Flow está pensando...
                        </Text>
                      </View>
                    </View>
                  </View>
                ) : null}
              </>
            )}
          </ScrollView>

          {sendError ? <Text style={styles.sendError}>{sendError}</Text> : null}

          <View
            style={[
              styles.composer,
              {
                marginBottom:
                  Platform.OS === 'android' && isKeyboardVisible
                    ? 0
                    : Math.max(insets.bottom, Spacing.twelve),
              },
            ]}
          >
            <View style={styles.inputContainer}>
              <TextInput
                style={styles.input}
                value={draft}
                onChangeText={(value) => {
                  setDraft(value);
                  if (sendError) setSendError(null);
                }}
                placeholder="Escribe tu pregunta..."
                placeholderTextColor={Colors.light.textMuted}
                multiline
                maxLength={MAX_MESSAGE_LENGTH}
                editable={Boolean(goalId && token) && !isSending}
                accessibilityLabel="Mensaje para Flow"
                returnKeyType="send"
                blurOnSubmit
                onSubmitEditing={handleSend}
              />
              <Text style={styles.characterCount}>
                {draft.length}/{MAX_MESSAGE_LENGTH}
              </Text>
            </View>
            <TouchableOpacity
              style={[
                styles.sendButton,
                (!draft.trim() || isSending || !goalId) &&
                  styles.sendButtonDisabled,
              ]}
              onPress={handleSend}
              disabled={!draft.trim() || isSending || !goalId}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Enviar mensaje"
            >
              {isSending ? (
                <ActivityIndicator
                  size="small"
                  color={Colors.shared.textOnPrimary}
                />
              ) : (
                <Feather
                  name="arrow-up"
                  size={20}
                  color={Colors.shared.textOnPrimary}
                />
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: Colors.light.background,
  },
  screenContent: {
    paddingBottom: Spacing.two,
  },
  screenContentKeyboardVisible: {
    paddingBottom: 0,
  },
  keyboardAvoidingView: {
    flex: 1,
  },
  container: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    gap: Spacing.twelve,
    paddingTop: Spacing.two,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.ten,
  },
  headerTitleContainer: {
    flex: 1,
  },
  headerEyebrow: {
    color: Colors.light.primary,
    fontSize: FontSizes.caption,
    fontWeight: FontWeights.bold,
    letterSpacing: 0.8,
  },
  headerTitle: {
    color: Colors.light.text,
    fontSize: FontSizes.title,
    fontWeight: FontWeights.bold,
  },
  avatar: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalContextCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.twelve,
    padding: Spacing.twelve,
    borderRadius: BorderRadius.feature,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.cardBackground,
  },
  goalIcon: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: BorderRadius.medium,
    backgroundColor: Colors.light.backgroundSelected,
  },
  goalTextContainer: {
    flex: 1,
  },
  goalLabel: {
    color: Colors.light.textSecondary,
    fontSize: FontSizes.micro,
    fontWeight: FontWeights.bold,
    letterSpacing: 0.8,
  },
  goalTitle: {
    color: Colors.light.text,
    fontSize: FontSizes.bodyLarge,
    fontWeight: FontWeights.bold,
    marginTop: Spacing.half,
  },
  goalContextDetail: {
    color: Colors.light.textSecondary,
    fontSize: FontSizes.body,
    fontWeight: FontWeights.medium,
  },
  suggestionsLabel: {
    color: Colors.light.textSecondary,
    fontSize: FontSizes.micro,
    fontWeight: FontWeights.bold,
    letterSpacing: 0.8,
  },
  suggestions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  suggestionChip: {
    paddingHorizontal: Spacing.ten,
    paddingVertical: Spacing.two,
    borderRadius: BorderRadius.large,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.cardBackground,
  },
  suggestionText: {
    color: Colors.light.primary,
    fontSize: FontSizes.small,
    fontWeight: FontWeights.medium,
  },
  messageList: {
    flex: 1,
  },
  messageListContent: {
    flexGrow: 1,
    justifyContent: 'flex-end',
    gap: Spacing.ten,
    paddingVertical: Spacing.two,
  },
  stateCard: {
    flex: 1,
    minHeight: 180,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.twelve,
    padding: Spacing.twenty,
  },
  stateText: {
    color: Colors.light.textSecondary,
    fontSize: FontSizes.body,
    lineHeight: 19,
    textAlign: 'center',
  },
  emptyIcon: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: BorderRadius.large,
    backgroundColor: Colors.light.backgroundSelected,
  },
  emptyTitle: {
    color: Colors.light.text,
    fontSize: FontSizes.title,
    fontWeight: FontWeights.bold,
  },
  retryButton: {
    paddingHorizontal: Spacing.twelve,
    paddingVertical: Spacing.two,
    borderRadius: BorderRadius.medium,
    backgroundColor: Colors.light.primary,
  },
  retryButtonText: {
    color: Colors.shared.textOnPrimary,
    fontSize: FontSizes.body,
    fontWeight: FontWeights.semibold,
  },
  messageRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
    paddingRight: Spacing.twenty,
  },
  userMessageRow: {
    justifyContent: 'flex-end',
    paddingLeft: Spacing.twenty,
    paddingRight: 0,
  },
  flowMessageIcon: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  messageBubble: {
    maxWidth: '88%',
    paddingHorizontal: Spacing.twelve,
    paddingVertical: Spacing.ten,
    borderRadius: BorderRadius.feature,
  },
  flowMessageBubble: {
    borderBottomLeftRadius: BorderRadius.small,
    backgroundColor: Colors.light.cardBackground,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  userMessageBubble: {
    borderBottomRightRadius: BorderRadius.small,
    backgroundColor: Colors.light.primary,
  },
  messageAuthor: {
    color: Colors.light.primary,
    fontSize: FontSizes.micro,
    fontWeight: FontWeights.bold,
    letterSpacing: 0.7,
    marginBottom: Spacing.one,
  },
  messageText: {
    color: Colors.light.text,
    fontSize: FontSizes.bodyLarge,
    lineHeight: 20,
  },
  userMessageText: {
    color: Colors.shared.textOnPrimary,
  },
  thinkingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  thinkingText: {
    color: Colors.light.textSecondary,
    fontSize: FontSizes.body,
  },
  sendError: {
    color: Colors.light.error,
    fontSize: FontSizes.small,
    lineHeight: 16,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
    padding: Spacing.two,
    borderWidth: 1,
    borderColor: Colors.light.border,
    borderRadius: BorderRadius.feature,
    backgroundColor: Colors.light.cardBackground,
  },
  inputContainer: {
    flex: 1,
    minHeight: 42,
  },
  input: {
    maxHeight: 110,
    minHeight: 40,
    paddingHorizontal: Spacing.two,
    paddingTop: Spacing.two,
    color: Colors.light.text,
    fontSize: FontSizes.bodyLarge,
    textAlignVertical: 'top',
  },
  characterCount: {
    alignSelf: 'flex-end',
    paddingHorizontal: Spacing.two,
    color: Colors.light.textMuted,
    fontSize: FontSizes.micro,
  },
  sendButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: BorderRadius.medium,
    backgroundColor: Colors.light.primary,
  },
  sendButtonDisabled: {
    opacity: 0.45,
  },
});
