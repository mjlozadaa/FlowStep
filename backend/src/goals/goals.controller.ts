import { Controller, Post, Get, Patch, Delete, Body, Param, ParseIntPipe, UseGuards, Request, Query } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiResponse, ApiParam, ApiQuery } from '@nestjs/swagger';
import { GoalsService } from './goals.service';
import { CreateGoalDto } from './dto/create-goal.dto';
import { UpdateGoalPriorityDto } from './dto/update-goal-priority.dto';
import { UpdateGoalDto } from './dto/update-goal.dto';
import { GoalQueryDto } from './dto/goal-query.dto';
import { GoalStatusTransitionDto } from './dto/goal-status-transition.dto';
import { UpdateGoalDueDateDto } from './dto/update-goal-due-date.dto';
import { WeeklySummaryQueryDto } from './dto/weekly-summary-query.dto';
import { ApplyAlternativeDto } from './dto/apply-alternative.dto';
import { SubmitEvaluationDto } from './dto/submit-evaluation.dto';
import { CheckEvaluationAnswerDto } from './dto/check-evaluation-answer.dto';
import { AddReinforcementDto } from './dto/add-reinforcement.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@ApiTags('Objetivos')
@ApiBearerAuth('JWT-auth')
@Controller('goals')
@UseGuards(JwtAuthGuard)
export class GoalsController {
  constructor(private readonly goalsService: GoalsService) {}

  @Post()
  @ApiOperation({
    summary: 'Registrar objetivo y generar plan adaptado con IA (HU-01, HU-02, HU-09, HU-36)',
    description: 'Registra un nuevo objetivo para el usuario autenticado, consulta su disponibilidad horaria y genera automáticamente mediante Google Gemini las etapas, actividades y cronograma inicial adaptados.',
  })
  @ApiResponse({
    status: 201,
    description: 'Objetivo y plan generado con éxito.',
    schema: {
      example: {
        goal_id: 1,
        user_id: 1,
        title: 'Aprender Francés Básico',
        user_description: 'Quiero aprender frases esenciales para viajar a París.',
        priority: 'high',
        status: 'active',
        start_date: '2026-10-28',
        due_date: '2026-12-31',
        stages: [
          {
            stage_id: 1,
            name: 'Fundamentos de Francés',
            description: 'Bases de pronunciación y vocabulario.',
            sort_order: 1,
            activities: [
              {
                activity_id: 1,
                title: 'Aprender el alfabeto y sonidos vocálicos',
                type: 'learning',
                estimated_minutes: 30,
                sort_order: 1,
                status: 'pending',
                schedules: [
                  {
                    schedule_id: 1,
                    version_number: 1,
                    scheduled_date: '2026-11-02',
                    start_time: '18:00',
                    end_time: '20:00',
                    reason: 'initial_plan',
                  },
                ],
              },
            ],
          },
        ],
      },
    },
  })
  @ApiResponse({
    status: 401,
    description: 'No autorizado. Se requiere un token Bearer válido.',
  })
  create(@Request() req: any, @Body() createGoalDto: CreateGoalDto) {
    return this.goalsService.create(req.user.userId, createGoalDto);
  }

  @Get()
  @ApiOperation({
    summary: 'Listar todos los objetivos del usuario autenticado (HU-44, HU-45)',
    description: 'Retorna los objetivos registrados por el usuario, con soporte para filtrado por estado (?status=active|paused|archived|completed) y ordenamiento por prioridad (?sortBy=priority).',
  })
  @ApiResponse({
    status: 200,
    description: 'Lista de objetivos recuperada exitosamente.',
  })
  findAll(@Request() req: any, @Query() query: GoalQueryDto) {
    if (query?.status || query?.sortBy) {
      return this.goalsService.getOverview(req.user.userId, query);
    }
    return this.goalsService.findAllByUser(req.user.userId);
  }

  @Get('overview')
  @ApiOperation({
    summary: 'Visión general de objetivos con ritmo y orden por prioridad (HU-44, HU-45, HU-48)',
    description: 'Consulta v_goal_overview para retornar el listado completo de metas con avance ponderado, estado de ritmo (on_track, behind, paused, closed) y posición calculada por prioridad.',
  })
  @ApiResponse({
    status: 200,
    description: 'Visión general de objetivos recuperada exitosamente.',
  })
  getOverview(@Request() req: any, @Query() query: GoalQueryDto) {
    return this.goalsService.getOverview(req.user.userId, query);
  }

  @Get('summary')
  @ApiOperation({
    summary: 'Resumen consolidado de objetivos del usuario (HU-48)',
    description: 'Consulta v_user_goal_summary retornando cantidad de objetivos activos, en pausa, archivados, completados, con retraso y porcentaje global de avance.',
  })
  @ApiResponse({
    status: 200,
    description: 'Resumen consolidado recuperado exitosamente.',
  })
  getUserSummary(@Request() req: any) {
    return this.goalsService.getUserSummary(req.user.userId);
  }

  @Get('history')
  @ApiOperation({
    summary: 'Consultar objetivos anteriores (archivados y completados) (HU-47)',
    description: 'Consulta v_goal_history retornando objetivos cerrados (archivados o completados) con fecha de cierre y resultados obtenidos.',
  })
  @ApiQuery({ name: 'status', required: false, enum: ['archived', 'completed', 'all'] })
  @ApiResponse({
    status: 200,
    description: 'Historial de objetivos anteriores recuperado exitosamente.',
  })
  getGoalHistory(@Request() req: any, @Query('status') status?: string) {
    return this.goalsService.getGoalHistory(req.user.userId, status);
  }

  @Get('delay-alerts')
  @ApiOperation({
    summary: 'Consultar alertas activas de retraso (HU-25)',
    description: 'Consulta v_goal_delay_alert para retornar alertas detalladas que identifican la meta y la actividad específica afectada por retrasos.',
  })
  @ApiResponse({
    status: 200,
    description: 'Alertas de retraso recuperadas exitosamente.',
  })
  getDelayAlerts(@Request() req: any) {
    return this.goalsService.getDelayAlerts(req.user.userId);
  }

  @Get('weekly-summary')
  @ApiOperation({
    summary: 'Recibir resumen periódico / semanal de progreso (HU-23)',
    description: 'Ejecuta la función fn_progress_summary para retornar el resumen de la semana: distribución diaria L-D de minutos invertidos, porcentaje de cumplimiento, actividades listas vs pendientes y desglose por objetivo.',
  })
  @ApiResponse({
    status: 200,
    description: 'Resumen semanal recuperado exitosamente.',
  })
  getWeeklySummary(@Request() req: any, @Query() query: WeeklySummaryQueryDto) {
    return this.goalsService.getWeeklySummary(req.user.userId, query.startDate, query.endDate);
  }

  @Get('progress')
  @ApiOperation({
    summary: 'Consultar porcentaje de avance de todos los objetivos del usuario (HU-22)',
    description: 'Consulta el porcentaje ponderado y métricas de avance de todos los objetivos activos del usuario autenticado a través de la vista v_goal_progress.',
  })
  @ApiResponse({
    status: 200,
    description: 'Listado de avance de los objetivos.',
    schema: {
      example: [
        {
          goal_id: 1,
          user_id: 1,
          goal_title: 'Aprender Francés Básico',
          goal_status: 'active',
          total_activities: 8,
          completed_activities: 4,
          total_estimated_minutes: 240,
          completed_estimated_minutes: 120,
          progress_percentage: '50.00',
        },
      ],
    },
  })
  getAllProgress(@Request() req: any) {
    return this.goalsService.getAllGoalsProgress(req.user.userId);
  }

  @Get('pace')
  @ApiOperation({
    summary: 'Consultar comparativa de ritmo esperado y real de todos los objetivos (HU-24)',
    description: 'Retorna el estado de ritmo (on_track, behind, no_schedule), avance esperado vs. real y posibles retrasos de todas las metas del usuario mediante v_goal_pace.',
  })
  @ApiResponse({
    status: 200,
    description: 'Listado de ritmo y posibles alertas de retraso.',
  })
  getAllPace(@Request() req: any) {
    return this.goalsService.getAllGoalsPace(req.user.userId);
  }

  @Get('personalized-recommendations')
  @ApiOperation({
    summary: 'Recibir recomendaciones personalizadas según el progreso del usuario (HU-43)',
    description: 'Analiza el estado general, ritmo y posibles retrasos de todas las metas activas del usuario para generar recomendaciones adaptadas con IA.',
  })
  @ApiResponse({
    status: 200,
    description: 'Recomendaciones personalizadas generadas exitosamente.',
  })
  getPersonalizedRecommendations(@Request() req: any) {
    return this.goalsService.getPersonalizedRecommendations(req.user.userId);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Consultar detalle completo de un objetivo con etapas y actividades',
    description: 'Obtiene el objetivo específico con todas sus etapas, actividades y cronogramas asociados.',
  })
  @ApiParam({ name: 'id', description: 'ID del objetivo', example: 1 })
  @ApiResponse({
    status: 200,
    description: 'Detalle del objetivo con su plan estructurado.',
  })
  @ApiResponse({
    status: 404,
    description: 'Objetivo no encontrado o no pertenece al usuario autenticado.',
  })
  findOne(@Request() req: any, @Param('id', ParseIntPipe) id: number) {
    return this.goalsService.findOneByUser(req.user.userId, id);
  }

  @Get(':id/progress')
  @ApiOperation({
    summary: 'Consultar progreso ponderado del objetivo (HU-03)',
    description: 'Consulta la vista calculada de base de datos (v_goal_progress) retornando porcentaje y métricas ponderadas por minutos de actividades.',
  })
  @ApiParam({ name: 'id', description: 'ID del objetivo', example: 1 })
  @ApiResponse({
    status: 200,
    description: 'Progreso y estadísticas del objetivo.',
    schema: {
      example: {
        goal_id: 1,
        user_id: 1,
        goal_title: 'Aprender Francés Básico',
        goal_status: 'active',
        total_activities: 8,
        completed_activities: 4,
        total_estimated_minutes: 240,
        completed_estimated_minutes: 120,
        progress_percentage: '50.00',
      },
    },
  })
  @ApiResponse({
    status: 404,
    description: 'Objetivo no encontrado.',
  })
  getProgress(@Request() req: any, @Param('id', ParseIntPipe) id: number) {
    return this.goalsService.getProgress(id, req.user.userId);
  }

  @Get(':id/pace')
  @ApiOperation({
    summary: 'Comparar ritmo esperado y real de un objetivo (HU-24)',
    description: 'Compara el progreso real acumulado contra el cronograma esperado a la fecha actual, identificando retrasos y retornando alertas oportunas (pace_status, delay_minutes, alert_message).',
  })
  @ApiParam({ name: 'id', description: 'ID del objetivo', example: 1 })
  @ApiResponse({
    status: 200,
    description: 'Comparativa de ritmo y detección de retraso.',
    schema: {
      example: {
        goal_id: 1,
        user_id: 1,
        goal_title: 'Aprender Francés Básico',
        goal_status: 'active',
        total_activities: 8,
        completed_activities: 2,
        total_estimated_minutes: 240,
        completed_estimated_minutes: 60,
        progress_percentage: '25.00',
        as_of_date: '2026-11-04',
        scheduled_estimated_minutes: 240,
        expected_completed_minutes: 120,
        expected_progress_percentage: '50.00',
        pace_status: 'behind',
        is_delayed: true,
        delay_minutes: 60,
        delay_percentage: 25.0,
        alert_message: 'Atención: Tienes un posible retraso de 60 minutos (25% por debajo del plan esperado a la fecha). Te recomendamos reprogramar o dedicar una sesión de estudio.',
      },
    },
  })
  @ApiResponse({
    status: 404,
    description: 'Objetivo no encontrado.',
  })
  getGoalPace(@Request() req: any, @Param('id', ParseIntPipe) id: number) {
    return this.goalsService.getGoalPace(id, req.user.userId);
  }

  @Get(':id/charts')
  @ApiOperation({
    summary: 'Consultar datos agregados para visualización gráfica del progreso (HU-21)',
    description: 'Retorna datos estructurados para renderizar gráficos en la aplicación móvil: serie temporal semanal de esfuerzo y avance (v_goal_weekly_progress), distribución por estados (dona/pastel) y barras de avance comparativo por etapa (v_stage_progress).',
  })
  @ApiParam({ name: 'id', description: 'ID del objetivo', example: 1 })
  @ApiResponse({
    status: 200,
    description: 'Datos analíticos y de gráficas del objetivo recuperados exitosamente.',
    schema: {
      example: {
        goal_id: 1,
        goal_title: 'Aprender Francés Básico',
        summary: {
          progress_percentage: '50.00',
          total_activities: 8,
          completed_activities: 4,
          total_estimated_minutes: 240,
          completed_estimated_minutes: 120,
          total_minutes_spent: 105,
        },
        weekly_progress: [
          {
            week_start: '2026-11-02',
            minutes_spent: 45,
            completed_estimated_minutes: 60,
            planned_estimated_minutes: 60,
          },
        ],
        status_distribution: {
          completed: 4,
          in_progress: 0,
          pending: 4,
          skipped: 0,
        },
        stage_progress: [
          {
            stage_id: 1,
            stage_name: 'Fundamentos de Francés',
            sort_order: 1,
            total_activities: 4,
            completed_activities: 2,
            progress_percentage: '50.00',
          },
        ],
      },
    },
  })
  @ApiResponse({
    status: 404,
    description: 'Objetivo no encontrado.',
  })
  getGoalChartData(@Request() req: any, @Param('id', ParseIntPipe) id: number) {
    return this.goalsService.getGoalChartData(id, req.user.userId);
  }

  @Get(':id/weekly-progress')
  @ApiOperation({
    summary: 'Consultar serie semanal de esfuerzo y avance de un objetivo (HU-21)',
    description: 'Consulta directamente la vista v_goal_weekly_progress retornando la serie histórica semanal de minutos dedicados, completados y planificados.',
  })
  @ApiParam({ name: 'id', description: 'ID del objetivo', example: 1 })
  @ApiResponse({
    status: 200,
    description: 'Serie temporal semanal recuperada exitosamente.',
  })
  @ApiResponse({
    status: 404,
    description: 'Objetivo no encontrado.',
  })
  getWeeklyProgress(@Request() req: any, @Param('id', ParseIntPipe) id: number) {
    return this.goalsService.getGoalWeeklyProgress(id, req.user.userId);
  }

  @Patch(':id/pause')
  @ApiOperation({
    summary: 'Pausar un objetivo (HU-32)',
    description: 'Pausa el objetivo deteniendo temporalmente su planificación sin perder el progreso ni historial registrado.',
  })
  @ApiParam({ name: 'id', description: 'ID del objetivo a pausar', example: 1 })
  @ApiResponse({
    status: 200,
    description: 'Objetivo pausado exitosamente.',
  })
  @ApiResponse({
    status: 400,
    description: 'Transición de estado no permitida desde el estado actual.',
  })
  @ApiResponse({
    status: 404,
    description: 'Objetivo no encontrado.',
  })
  pause(
    @Request() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: GoalStatusTransitionDto,
  ) {
    return this.goalsService.pauseGoal(req.user.userId, id, dto?.reason);
  }

  @Patch(':id/resume')
  @ApiOperation({
    summary: 'Reanudar un objetivo pausado (HU-33)',
    description: 'Reanuda un objetivo que se encontraba en pausa conservando todo el progreso anterior registrado.',
  })
  @ApiParam({ name: 'id', description: 'ID del objetivo a reanudar', example: 1 })
  @ApiResponse({
    status: 200,
    description: 'Objetivo reanudado exitosamente.',
  })
  @ApiResponse({
    status: 400,
    description: 'Transición de estado no permitida desde el estado actual.',
  })
  @ApiResponse({
    status: 404,
    description: 'Objetivo no encontrado.',
  })
  resume(
    @Request() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: GoalStatusTransitionDto,
  ) {
    return this.goalsService.resumeGoal(req.user.userId, id, dto?.reason);
  }

  @Patch(':id/archive')
  @ApiOperation({
    summary: 'Archivar un objetivo (HU-46)',
    description: 'Archiva el objetivo para organizar la lista de metas activas, registrando fecha de cierre y retirándolo de alertas de retraso.',
  })
  @ApiParam({ name: 'id', description: 'ID del objetivo a archivar', example: 1 })
  @ApiResponse({
    status: 200,
    description: 'Objetivo archivado exitosamente.',
  })
  @ApiResponse({
    status: 400,
    description: 'Transición de estado no permitida desde el estado actual.',
  })
  @ApiResponse({
    status: 404,
    description: 'Objetivo no encontrado.',
  })
  archive(
    @Request() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: GoalStatusTransitionDto,
  ) {
    return this.goalsService.archiveGoal(req.user.userId, id, dto?.reason);
  }

  @Patch(':id/due-date')
  @ApiOperation({
    summary: 'Modificar la fecha límite de un objetivo (HU-34)',
    description: 'Actualiza la fecha límite del objetivo registrando el cambio en GOAL_DEADLINE_HISTORY.',
  })
  @ApiParam({ name: 'id', description: 'ID del objetivo a modificar', example: 1 })
  @ApiResponse({
    status: 200,
    description: 'Fecha límite actualizada exitosamente.',
  })
  @ApiResponse({
    status: 400,
    description: 'La fecha límite no es válida o es anterior al inicio del objetivo.',
  })
  @ApiResponse({
    status: 404,
    description: 'Objetivo no encontrado.',
  })
  updateDueDate(
    @Request() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateGoalDueDateDto,
  ) {
    return this.goalsService.updateDueDate(req.user.userId, id, dto.due_date, dto?.reason);
  }

  @Patch(':id/priority')
  @ApiOperation({
    summary: 'Establecer o modificar la prioridad del objetivo (HU-06)',
    description: 'Permite actualizar el nivel de prioridad de un objetivo existente (high, medium, low).',
  })
  @ApiParam({ name: 'id', description: 'ID del objetivo', example: 1 })
  @ApiResponse({
    status: 200,
    description: 'Prioridad del objetivo actualizada exitosamente.',
  })
  @ApiResponse({
    status: 404,
    description: 'Objetivo no encontrado.',
  })
  updatePriority(
    @Request() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Body() updateGoalPriorityDto: UpdateGoalPriorityDto,
  ) {
    return this.goalsService.updatePriority(req.user.userId, id, updateGoalPriorityDto.priority);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Actualizar parcialmente un objetivo',
    description: 'Permite actualizar título, descripción, fecha límite, prioridad o estado del objetivo.',
  })
  @ApiParam({ name: 'id', description: 'ID del objetivo', example: 1 })
  @ApiResponse({
    status: 200,
    description: 'Objetivo actualizado exitosamente.',
  })
  @ApiResponse({
    status: 404,
    description: 'Objetivo no encontrado.',
  })
  update(
    @Request() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Body() updateGoalDto: UpdateGoalDto,
  ) {
    return this.goalsService.update(req.user.userId, id, updateGoalDto);
  }

  @Get(':id/recommendations')
  @ApiOperation({
    summary: 'Recomendar ajustes por retraso o dificultad con explicación (HU-04, HU-26, HU-30)',
    description: 'Identifica retrasos mediante v_goal_delay_alert y notas de dificultad para generar con IA un diagnóstico estructurado y explicaciones de ajuste.',
  })
  @ApiParam({ name: 'id', description: 'ID del objetivo', example: 1 })
  getRecommendations(
    @Request() req: any,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.goalsService.getGoalRecommendations(req.user.userId, id);
  }

  @Get(':id/alternatives')
  @ApiOperation({
    summary: 'Recibir alternativas de replanificación (HU-27, HU-28, HU-29, HU-30, HU-51)',
    description: 'Genera múltiples escenarios de ajuste (balanceado, intensivo de aprendizaje, extensión de tiempo) respetando disponibilidad e historial.',
  })
  @ApiParam({ name: 'id', description: 'ID del objetivo', example: 1 })
  getAlternatives(
    @Request() req: any,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.goalsService.getReplanAlternatives(req.user.userId, id);
  }

  @Post(':id/alternatives/apply')
  @ApiOperation({
    summary: 'Seleccionar y aplicar una propuesta de replanificación (HU-31, HU-52, HU-08)',
    description: 'Aplica el escenario seleccionado, actualiza fechas límite si corresponde y genera nuevas versiones de programación con motivo ai_adjustment.',
  })
  @ApiParam({ name: 'id', description: 'ID del objetivo', example: 1 })
  applyAlternative(
    @Request() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ApplyAlternativeDto,
  ) {
    return this.goalsService.applyReplanAlternative(req.user.userId, id, dto);
  }

  @Post(':id/alternatives/reject')
  @ApiOperation({
    summary: 'Rechazar cambios propuestos en la planificación (HU-31)',
    description: 'Conserva el plan y cronograma original sin modificaciones cuando el usuario decide no aplicar ninguna propuesta.',
  })
  @ApiParam({ name: 'id', description: 'ID del objetivo', example: 1 })
  rejectAlternative(
    @Request() req: any,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.goalsService.rejectReplanAlternative(req.user.userId, id);
  }

  @Get(':id/knowledge')
  @ApiOperation({
    summary: 'Consultar conocimientos necesarios para el objetivo (HU-37)',
    description: 'Retorna los conocimientos y temas organizados requeridos antes o durante la ejecución del objetivo.',
  })
  @ApiParam({ name: 'id', description: 'ID del objetivo', example: 1 })
  getKnowledge(
    @Request() req: any,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.goalsService.getGoalKnowledge(req.user.userId, id);
  }

  @Get(':id/resources')
  @ApiOperation({
    summary: 'Acceder a recursos de aprendizaje asociados al objetivo (HU-05, HU-38)',
    description: 'Obtiene recursos de aprendizaje estructurados y clasificados por tema y tipo.',
  })
  @ApiParam({ name: 'id', description: 'ID del objetivo', example: 1 })
  getResources(
    @Request() req: any,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.goalsService.getGoalResources(req.user.userId, id);
  }

  @Get(':id/evaluation')
  @ApiOperation({
    summary: 'Generar evaluación diagnóstica de conocimientos (HU-40)',
    description: 'Genera un quiz de preguntas de opción múltiple sobre el objetivo o, si se indica activity_id, solo sobre el tema de esa actividad.',
  })
  @ApiParam({ name: 'id', description: 'ID del objetivo', example: 1 })
  @ApiQuery({ name: 'activity_id', required: false, description: 'ID de una actividad del objetivo', example: 1 })
  getEvaluation(
    @Request() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Query('activity_id', new ParseIntPipe({ optional: true })) activityId?: number,
  ) {
    return this.goalsService.getGoalEvaluation(req.user.userId, id, activityId);
  }

  @Post(':id/evaluation/answer')
  @ApiOperation({
    summary: 'Corregir una respuesta de la evaluación (HU-40, HU-41)',
    description:
      'Registra la primera respuesta del usuario a una pregunta y devuelve si fue correcta, la opción correcta y la explicación. Las respuestas correctas no se envían antes de responder.',
  })
  @ApiParam({ name: 'id', description: 'ID del objetivo', example: 1 })
  checkEvaluationAnswer(
    @Request() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CheckEvaluationAnswerDto,
  ) {
    return this.goalsService.checkEvaluationAnswer(req.user.userId, id, dto);
  }

  @Post(':id/evaluation/submit')
  @ApiOperation({
    summary: 'Evaluar conocimientos y detectar temas por mejorar (HU-40, HU-41, HU-42)',
    description: 'Califica las respuestas de la evaluación, identifica debilidades y propone actividades de refuerzo.',
  })
  @ApiParam({ name: 'id', description: 'ID del objetivo', example: 1 })
  submitEvaluation(
    @Request() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SubmitEvaluationDto,
  ) {
    return this.goalsService.submitGoalEvaluation(req.user.userId, id, dto);
  }

  @Post(':id/reinforcement')
  @ApiOperation({
    summary: 'Agregar actividad de aprendizaje de refuerzo al plan (HU-42, HU-39)',
    description: 'Crea una actividad de tipo learning o reinforcement vinculada al tema con dificultad y la programa en el plan.',
  })
  @ApiParam({ name: 'id', description: 'ID del objetivo', example: 1 })
  addReinforcement(
    @Request() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AddReinforcementDto,
  ) {
    return this.goalsService.addReinforcementActivity(req.user.userId, id, dto);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Eliminar un objetivo con borrado lógico',
    description: 'Elimina de forma suave (soft delete) el objetivo del usuario.',
  })
  @ApiParam({ name: 'id', description: 'ID del objetivo', example: 1 })
  @ApiResponse({
    status: 200,
    description: 'Objetivo eliminado exitosamente.',
  })
  remove(
    @Request() req: any,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.goalsService.remove(req.user.userId, id);
  }
}
