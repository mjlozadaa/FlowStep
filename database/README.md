# Módulo de Base de Datos - FlowStep (Sprints 1 a 5)

Este módulo contiene los esquemas DDL, vistas, migración del Sprint 2, datos de demostración y pruebas de PostgreSQL de **FlowStep**. El Sprint 2 cubre HU-06, HU-07, HU-11, HU-13, HU-14, HU-16, HU-35 y HU-36, según el ER y las entidades existentes del backend.

---

## 1. Arquitectura de Base de Datos

* **Motor:** PostgreSQL 15 (Alpine)
* **Contenedor:** Docker Compose (`backend/docker-compose.yml`)
* **Mapeo ORM:** TypeORM (NestJS)
* **Principio de Diseño:** *"Derived data is NOT stored: it is computed with views"*. El progreso de objetivos y etapas no se persiste en columnas calculadas; se deriva en tiempo real a través de vistas SQL optimizadas.

---

## 2. Diagrama Entidad - Relación (alcance de los Sprints 1 y 2)

```mermaid
erDiagram
    APP_USER ||--o{ GOAL : "posee (1:N)"
    GOAL ||--o{ STAGE : "se divide en (1:N)"
    STAGE ||--o{ ACTIVITY : "contiene (1:N)"
    ACTIVITY ||--o{ ACTIVITY : "sub-actividad (1:N reflexiva)"
    APP_USER ||--o{ AVAILABILITY : "dispone de franjas"
    APP_USER ||--o| USER_AVAILABILITY_PREFERENCE : "configura duracion de sesion"
    ACTIVITY ||--o{ ACTIVITY_SCHEDULE : "conserva versiones"
    ACTIVITY ||--o{ ACTIVITY_STATUS_HISTORY : "conserva transiciones"

    AVAILABILITY {
        int availability_id PK
        int user_id FK
        enum day_of_week
        time start_time
        time end_time
    }

    USER_AVAILABILITY_PREFERENCE {
        int user_id PK, FK
        int session_duration_minutes
    }

    ACTIVITY_SCHEDULE {
        int schedule_id PK
        int activity_id FK
        int recommendation_id
        int version_number
        date scheduled_date
        time start_time
        time end_time
        enum reason
        timestamp created_at
    }

    ACTIVITY_STATUS_HISTORY {
        int activity_status_history_id PK
        int activity_id FK
        enum previous_status
        enum new_status
        timestamp previous_completed_at
        timestamp changed_at
    }

    APP_USER {
        int user_id PK
        varchar(100) name
        varchar(255) email UK
        varchar(255) password_hash
        boolean is_active
        timestamp last_login_at
        timestamp created_at
        timestamp updated_at
        timestamp deleted_at
    }

    GOAL {
        int goal_id PK
        int user_id FK
        varchar(200) title
        text user_description
        date start_date
        date due_date
        GOAL_priority_enum priority
        GOAL_status_enum status
        timestamp closed_at
        timestamp created_at
        timestamp updated_at
        timestamp deleted_at
    }

    STAGE {
        int stage_id PK
        int goal_id FK
        varchar(150) name
        text description
        int sort_order
        date estimated_start_date
        date estimated_end_date
        timestamp created_at
        timestamp updated_at
    }

    ACTIVITY {
        int activity_id PK
        int stage_id FK
        int parent_activity_id FK
        int origin_recommendation_id
        varchar(200) title
        text description
        ACTIVITY_type_enum type
        ACTIVITY_priority_enum priority
        ACTIVITY_status_enum status
        ACTIVITY_origin_enum origin
        int sort_order
        int estimated_minutes
        timestamp completed_at
        timestamp created_at
        timestamp updated_at
        timestamp deleted_at
    }
```

---

## 3. Vistas de Negocio (HU-03)

### `v_goal_progress` / `V_GOAL_PROGRESS`
Calcula el progreso de cada objetivo sumando los minutos estimados de las tareas completadas y dividiéndolos entre el total de minutos estimados del objetivo.

$$\text{progress\_percentage} = \left(\frac{\sum \text{estimated\_minutes (actividades completadas)}}{\sum \text{estimated\_minutes (todas las actividades)}}\right) \times 100$$

* Si un objetivo no tiene actividades o la suma total de minutos es 0, retorna `0.00%`.
* No toma en cuenta actividades borradas lógicamente (`deleted_at IS NOT NULL`).
* Es compatible tanto con consultas sin comillas (`SELECT * FROM v_goal_progress;`, `SELECT * FROM V_GOAL_PROGRESS;`) como con consultas entre comillas (`SELECT * FROM "V_GOAL_PROGRESS";`).

Columnas retornadas:
* `goal_id`, `user_id`, `goal_title`, `goal_status`
* `total_activities`
* `completed_activities`
* `total_estimated_minutes`
* `completed_estimated_minutes`
* `progress_percentage` (numérico redondeado a 2 decimales)

### `v_stage_progress` / `V_STAGE_PROGRESS`
Aplica el mismo cálculo proporcional a nivel de cada etapa individual para permitir visualización en barras de progreso por fase.

---

## 4. Estructura de Scripts y Ejecución

```
database/
├── 01_schema.sql  # Creación de enums, tablas, restricciones, índices y triggers
├── 02_views.sql   # Vistas analíticas (v_goal_progress, v_stage_progress y alias)
├── 03_seeds.sql   # Datos de prueba con casos al 50%, 100% y 0%
├── 04_sprint2_schema.sql # Migración aditiva: disponibilidad y cronogramas
├── 05_sprint2_views.sql  # Tiempo disponible, programación vigente y compatibilidad
├── 06_sprint2_seeds.sql  # Demo independiente del Sprint 2
├── 07_sprint3_tracking.sql # Sesiones, incumplimientos, cronología y ritmo
├── 08_sprint3_seeds.sql    # Demo de seguimiento
├── 09_goal_management_schema.sql # Preferencias, historiales, avisos, sesiones y triggers
├── 10_goal_management_views.sql  # Visión general, alertas, resumen, calendario
├── 11_goal_management_seeds.sql  # Demo de gestión de objetivos
├── 12_learning_adaptation_schema.sql # Conocimientos, recursos, evaluación y recomendaciones IA
├── 13_learning_adaptation_views.sql  # Vistas de aprendizaje, debilidades y replanificación
├── 14_learning_adaptation_seeds.sql  # Demo de aprendizaje y adaptación
├── 15_streaks_schema.sql # Tablas de logros y rachas
├── 16_streaks_views.sql # Vistas y funciones de cálculo de rachas
├── 17_streaks_seeds.sql # Datos de demostración de rachas
├── 18_chat_schema.sql # Historial de chat por meta
├── cloud/
│   ├── cloud_setup.sql # Zona horaria y permisos para la base en la nube (Supabase)
├── tests/
│   ├── sprint2.sql # Pruebas de integridad y de las ocho HU con ROLLBACK
│   ├── sprint3.sql # Pruebas de seguimiento (HU-17 a HU-24)
│   ├── goal_management.sql # Pruebas de las 14 HU de gestión de objetivos
│   ├── learning_adaptation.sql # Pruebas de las 18 HU de aprendizaje y adaptación
│   ├── learning_persistence.sql # Pruebas de las columnas y vistas que usa el backend
│   └── backend.integration.cjs # Servicios y entidades reales contra PostgreSQL
└── README.md      # Este documento
```

### Ejecución con Docker Compose (Automática)
Desde la carpeta `backend`:
```bash
cd backend
# Iniciar PostgreSQL (los scripts se ejecutan si el volumen es nuevo):
docker compose up -d db
```
El contenedor monta `../database` en `/docker-entrypoint-initdb.d:ro` y ejecuta todos los scripts raíz (`01` a `18`) en orden. PostgreSQL solo inicializa volúmenes vacíos; en una base existente ejecuta `npm run db:setup` desde `backend`, o aplica directamente `database/18_chat_schema.sql`. No hace falta eliminar el volumen ni sus datos. Las pruebas están en una subcarpeta y no se ejecutan durante la inicialización.

### Ejecución Manual con `psql`
```bash
psql -v ON_ERROR_STOP=1 -U postgres -d flowstep_db -f database/01_schema.sql
psql -v ON_ERROR_STOP=1 -U postgres -d flowstep_db -f database/02_views.sql
psql -v ON_ERROR_STOP=1 -U postgres -d flowstep_db -f database/03_seeds.sql
psql -v ON_ERROR_STOP=1 -U postgres -d flowstep_db -f database/04_sprint2_schema.sql
psql -v ON_ERROR_STOP=1 -U postgres -d flowstep_db -f database/05_sprint2_views.sql
psql -v ON_ERROR_STOP=1 -U postgres -d flowstep_db -f database/06_sprint2_seeds.sql
```

Para actualizar una base existente con los scripts de rachas y chat, desde la raíz del repositorio:

```bash
psql -v ON_ERROR_STOP=1 -U postgres -d flowstep_db -f database/15_streaks_schema.sql
psql -v ON_ERROR_STOP=1 -U postgres -d flowstep_db -f database/16_streaks_views.sql
psql -v ON_ERROR_STOP=1 -U postgres -d flowstep_db -f database/18_chat_schema.sql
```

Para agregar también los datos de demostración de rachas, ejecuta `database/17_streaks_seeds.sql`. La migración de chat crea `CHAT_MESSAGE`, sus restricciones de rol/contenido y el índice `(goal_id, created_at)`; se puede volver a ejecutar.

### Consulta de Verificación
```sql
SELECT goal_id, goal_title, total_activities, completed_activities, total_estimated_minutes, completed_estimated_minutes, progress_percentage 
FROM v_goal_progress 
ORDER BY goal_id;
```

**Resultado esperado con los seeds:**
| goal_id | goal_title | total_activities | completed_activities | total_min | completed_min | progress_percentage |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: |
| 1 | Dominar NestJS y Arquitectura Limpia | 4 | 2 | 240 | 120 | **50.00%** |
| 2 | Diseño de Vistas y Optimización en PostgreSQL | 3 | 3 | 120 | 120 | **100.00%** |
| 3 | Diseño de Interfaz de Usuario para FlowStep Mobile | 2 | 0 | 210 | 0 | **0.00%** |

---

## 5. Observaciones y Recomendaciones para el Backend

Para asegurar una integración perfecta entre el equipo de Base de Datos y el equipo de Backend, se detallan las siguientes consideraciones técnicas:

1. **Consumo de la vista `v_goal_progress` en NestJS (HU-03):**  
   Actualmente el backend no expone un endpoint que retorne el porcentaje de avance de las metas. Se recomienda al equipo de backend:
   - Crear una entidad de vista en TypeORM `@ViewEntity({ name: 'v_goal_progress' })` o inyectar el DataSource para consultar `SELECT * FROM v_goal_progress WHERE goal_id = $1`.
   - Exponer esta información en `GET /goals/:id` o mediante un endpoint dedicado `GET /goals/:id/progress`.

2. **Compatibilidad de enums:**  
   Se mantienen los nombres que ya usa TypeORM, incluidos `GOAL_priority_enum` y `ACTIVITY_priority_enum`. Los tipos nuevos son `AVAILABILITY_day_of_week_enum` y `ACTIVITY_SCHEDULE_reason_enum`. El dominio lógico del ER es el mismo; no se renombra un tipo que el backend ya utiliza.

3. **Configuración de `synchronize`:**  
   La sincronización automática está desactivada por defecto. `app.module.ts` solo la activa si `DB_SYNCHRONIZE` vale exactamente `true`. Al administrar el esquema con los scripts SQL, mantener `DB_SYNCHRONIZE=false` en `backend/.env` o dejar la variable sin definir. La aplicación requiere que el esquema se haya inicializado y que las migraciones pendientes se hayan aplicado antes de arrancar. Reiniciar el backend después de cambiar esta variable.

## 6. Actualizar una base existente al Sprint 2

Con el Sprint 1 ya aplicado, ejecutar desde la raíz del repositorio y con el backend detenido:

```powershell
docker compose -f backend/docker-compose.yml up -d db
docker compose -f backend/docker-compose.yml exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d flowstep_db -f /docker-entrypoint-initdb.d/04_sprint2_schema.sql
docker compose -f backend/docker-compose.yml exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d flowstep_db -f /docker-entrypoint-initdb.d/05_sprint2_views.sql
# Opcional: agregar la demostración, sin modificar los ejemplos del Sprint 1.
docker compose -f backend/docker-compose.yml exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d flowstep_db -f /docker-entrypoint-initdb.d/06_sprint2_seeds.sql
```

Si el contenedor existente aún no tiene el nuevo montaje, `up -d` lo recrea conservando su volumen. También se pueden ejecutar los mismos archivos con `psql -f` desde el equipo.

`04` y `05` se pueden volver a aplicar. `04` añade las tablas si faltan para disponibilidad, preferencias de duración de sesión, cronogramas e historial de estados, y agrega los CHECKs incluso si TypeORM había creado previamente algunas tablas Sprint 2. No modifica filas existentes: si encuentra intervalos o valores inválidos, revierte toda esa migración para que puedan revisarse. No convierte esquemas arbitrarios ni enums con valores diferentes; presupone el Sprint 1 y las entidades actuales del backend. `06` evita duplicar su usuario, objetivo, etapa, actividades, franjas y versiones al repetirlo; se reserva exclusivamente para desarrollo y demostración.

## 7. Cobertura del Sprint 2

| Historia | Soporte de base de datos |
| --- | --- |
| HU-06 | `GOAL.priority` admite `high`, `medium`, `low`; reutiliza el enum del Sprint 1. |
| HU-07 | `v_availability_detail` deriva minutos por franja; `v_user_available_time` suma minutos semanales. `USER_AVAILABILITY_PREFERENCE` persiste la duración elegida por sesión (30, 60 o 120 minutos), no un total semanal redundante. |
| HU-11 | `ACTIVITY` permite editar campos, duración y orden; se conservan CHECKs y vistas de progreso. |
| HU-13 | `ACTIVITY.origin = 'manual'`, estado inicial `pending` y relación con `STAGE`. |
| HU-14 | `ACTIVITY_SCHEDULE` conserva filas por versión, con unicidad `(activity_id, version_number)`, versión positiva y fecha obligatoria. |
| HU-16 | `ACTIVITY.status = 'pending'` y `completed_at = NULL` reflejan el estado actual. `ACTIVITY_STATUS_HISTORY` conserva las transiciones y el valor previo de `completed_at`. |
| HU-35 | `AVAILABILITY`, enum de siete días de lunes a domingo, FK a usuario, fin posterior al inicio y unicidad por usuario/día/inicio. |
| HU-36 | Programación inicial y ajustes, duraciones en actividades y vista de compatibilidad con la disponibilidad real. |

No se agregan tablas de otros sprints del ER. `recommendation_id` queda nullable y sin FK hasta implementar `AI_RECOMMENDATION`, igual que en la entidad actual. La creación de horarios y el cálculo de la siguiente versión siguen a cargo del backend; SQL rechaza duplicados concurrentes, pero no reintenta la solicitud.

### Vistas nuevas

Todas tienen un alias equivalente entre comillas en mayúsculas. También hay alias `availability` y `activity_schedule` para las dos tablas.

* `v_availability_detail`: franjas de usuarios no eliminados y `available_minutes`, calculados con precisión de segundos.
* `v_user_available_time`: `user_id`, `total_slots`, `available_days`, `weekly_available_minutes`. Incluye usuarios sin franjas con ceros. El servicio del backend rechaza franjas solapadas; la vista suma las franjas persistidas directamente y no calcula la unión de intervalos.
* `v_activity_current_schedule`: una fila por actividad programada, eligiendo el mayor `version_number`. Excluye actividades, objetivos y usuarios eliminados lógicamente; una actividad aún sin programación no aparece.
* `v_activity_availability_fit`: programación vigente y `fits_availability`. Es `true` si día, horas y minutos estimados caben en una franja; `false` si no caben; `NULL` si falta disponibilidad, duración u horario completo. Verifica cada actividad, no conflictos entre actividades diferentes. No realiza llamadas a IA ni reprograma.

Las horas de cronogramas siguen siendo opcionales de forma independiente, como en el DTO del backend. Las restricciones no dependen de la disponibilidad actual: cambiar o borrar la rutina no debe borrar ni invalidar el historial. Las vistas de progreso del Sprint 1 no se unen a versiones de cronogramas y conservan su fórmula.

El borrado lógico conserva los cronogramas. El borrado físico de usuario/objetivo/etapa/actividad propaga `ON DELETE CASCADE`, conforme a las entidades del backend; el historial no es una auditoría inmutable después de un borrado físico.

### Demostración

`06_sprint2_seeds.sql` crea `sprint2.demo@flowstep.test` con contraseña `Password123!`, un objetivo de prioridad alta, una actividad planificada y una propia pendiente. La rutina suma **150 minutos** (lunes 60, miércoles 60, viernes 30). La actividad planificada tiene versiones `initial_plan`, `user_reschedule` y `ai_adjustment`; la vista vigente devuelve la versión 3. Los planes de esta demo son simulados y deterministas.

```sql
SELECT * FROM v_user_available_time
WHERE user_id = (SELECT user_id FROM "APP_USER" WHERE email = 'sprint2.demo@flowstep.test');

SELECT activity_title, version_number, scheduled_date, fits_availability
FROM v_activity_availability_fit
WHERE user_id = (SELECT user_id FROM "APP_USER" WHERE email = 'sprint2.demo@flowstep.test');
```

## 8. Pruebas

Ejecutar sobre una base de pruebas que tenga `01`, `02`, `04` y `05` aplicados (los seeds no son necesarios):

```powershell
psql -v ON_ERROR_STOP=1 -U postgres -d flowstep_sprint2_test -f database/tests/sprint2.sql
```

El script crea sus propias filas, verifica las ocho historias y casos inválidos, y termina con `ROLLBACK`. Como en cualquier transacción PostgreSQL, las secuencias pueden avanzar aunque se reviertan las filas. Un fallo produce un error de `psql`.

Para comprobar las entidades y servicios reales, instalar previamente las dependencias del backend y conectar un PostgreSQL temporal en un puerto local. Esta prueba solo acepta la base `flowstep_sprint2_test` en `127.0.0.1`:

```powershell
$env:FLOWSTEP_TEST_PORT = '55432' # Puerto del PostgreSQL temporal
$env:FLOWSTEP_TEST_PASSWORD = 'sprint2_test'
node database/tests/backend.integration.cjs
```

La integración usa `GoalsService`, `ActivitiesService` y `AvailabilityService` reales con TypeORM y `synchronize: false`. Solo sustituye Gemini por una respuesta fija, y revierte las filas al finalizar. No arranca la API ni modifica una base de uso cotidiano.

### PostgreSQL temporal con Docker (sin usar el volumen de desarrollo)

Desde la raíz del repositorio, este ejemplo crea un contenedor independiente en el puerto 55432 y almacena sus datos en memoria:

```powershell
$sprint2Scripts = (Resolve-Path database).Path
docker run --detach --rm --name flowstep-sprint2-test --publish 127.0.0.1:55432:5432 --tmpfs /var/lib/postgresql/data --env POSTGRES_PASSWORD=sprint2_test --env POSTGRES_DB=flowstep_sprint2_test --mount "type=bind,source=$sprint2Scripts,target=/docker-entrypoint-initdb.d,readonly" postgres:15-alpine
docker exec flowstep-sprint2-test pg_isready -U postgres -d flowstep_sprint2_test
```

Esperar a que termine la inicialización y `pg_isready` indique que acepta conexiones; después ejecutar:

```powershell
docker exec flowstep-sprint2-test psql -v ON_ERROR_STOP=1 -U postgres -d flowstep_sprint2_test -f /docker-entrypoint-initdb.d/tests/sprint2.sql
$env:FLOWSTEP_TEST_PORT = '55432'
$env:FLOWSTEP_TEST_PASSWORD = 'sprint2_test'
node database/tests/backend.integration.cjs
# El contenedor temporal y sus datos se eliminan al detenerlo:
docker stop flowstep-sprint2-test
```

## 9. Sprint 3 · Registro e indicadores

Aplica `07_sprint3_tracking.sql` después de `04_sprint2_schema.sql` y
`05_sprint2_views.sql` del Sprint 2 integrado en `main`. El script requiere
`ACTIVITY_STATUS_HISTORY`, incorporada al `04` por el PR #9. Si la base tiene
una versión anterior de `04`, vuelve a aplicar primero el `04` actualizado.
Para un volumen existente ejecuta el `07` explícitamente con
`psql -v ON_ERROR_STOP=1 -f database/07_sprint3_tracking.sql` usando tu conexión.

| Historia | Contrato de base de datos |
| --- | --- |
| HU-17 y HU-18 | `WORK_SESSION` admite varias sesiones por actividad. Los minutos son positivos. La dificultad de 1 a 5 y las notas son opcionales. |
| HU-19 | `SCHEDULE_MISS` registra un motivo del catálogo `MISS_REASON` y un detalle opcional por versión del horario. La versión anterior sigue siendo consultable después de reprogramar. Esta operación requiere un horario existente. |
| HU-20 | `v_activity_timeline` reúne sesiones, cambios de estado registrados, versiones e incumplimientos. Incluye `user_id`, `goal_id`, `activity_id`, `event_date`, `recorded_at`, `event_type`, `event_id` y `details` en JSON. |
| HU-22 | `v_goal_pace.progress_percentage` reutiliza la ponderación por minutos estimados de `v_goal_progress`. |
| HU-24 | `v_goal_pace` compara `effective_completed_minutes` (minutos estimados completados, más el tiempo registrado en actividades abiertas hasta el 90% de su estimación) con los minutos que debían completarse hasta hoy inclusive. Usa la versión vigente de cada horario y la fecha de la sesión de PostgreSQL. Devuelve `behind`, `on_track` o `no_schedule` si no hay minutos estimados programados. |
| HU-21 | `v_goal_weekly_progress` devuelve minutos dedicados, estimados completados y estimados planificados por semana, con el lunes como inicio. |

El gráfico se deriva del estado actual. Si se reabre una actividad o se
reprograma, sus minutos completados o planificados se recalculan. Las semanas
sin eventos se pueden rellenar con cero en el cliente. La cronología muestra
los cambios de estado que efectivamente quedaron registrados por el backend.

Las consultas de la API deben filtrar por el `user_id` autenticado y verificar
que cada actividad u horario pertenezca a ese usuario antes de insertar.
Para probar las siete historias sobre una base temporal con los esquemas y
vistas aplicados, ejecuta `database/tests/sprint3.sql` con `ON_ERROR_STOP=1`.
Las filas de prueba se revierten al terminar.

### Datos de demostracion del Sprint 3

Ejecuta `08_sprint3_seeds.sql` despues de `07`. En la consola de psql,
abierta desde la raiz del proyecto, usa `\i database/08_sprint3_seeds.sql`.
El usuario de demostracion es `sprint3.demo@flowstep.test`, con la
contrasena `Password123!`. Los registros permanecen guardados.

El script agrega tres objetivos, seis actividades, cinco sesiones con
**125 minutos** de esfuerzo, tres cambios de estado, una incidencia y
seis versiones de agenda. En la fecha de la primera carga, el objetivo
de SQL tiene **25%** de avance y atraso, el de modelado tiene **50%** y
esta al dia, y el tercero queda sin agenda. Las fechas se conservan al
repetir la carga, por lo que el ritmo cambia con el paso de los dias.
El script puede repetirse sin duplicar los ejemplos existentes.

```sql
SELECT w.*
FROM "WORK_SESSION" w
JOIN "ACTIVITY" a ON a.activity_id = w.activity_id
JOIN "STAGE" s ON s.stage_id = a.stage_id
JOIN "GOAL" g ON g.goal_id = s.goal_id
JOIN "APP_USER" u ON u.user_id = g.user_id
WHERE u.email = 'sprint3.demo@flowstep.test'
ORDER BY w.session_date, w.session_id;

SELECT goal_title, progress_percentage, expected_progress_percentage, pace_status
FROM v_goal_pace
WHERE user_id = (SELECT user_id FROM "APP_USER" WHERE email = 'sprint3.demo@flowstep.test');

SELECT * FROM v_goal_weekly_progress
WHERE user_id = (SELECT user_id FROM "APP_USER" WHERE email = 'sprint3.demo@flowstep.test')
ORDER BY goal_id, week_start;
```

## 10. Sprint 3 · Gestión de objetivos, avisos y cuenta

Aplica `09_goal_management_schema.sql` y `10_goal_management_views.sql` después de `07`.
Ambos son transaccionales y se pueden repetir; no modifican filas existentes.
`11_goal_management_seeds.sql` es opcional (solo demostración).

Para un volumen existente, desde la raíz del repositorio y con el backend detenido:

```powershell
docker compose -f backend/docker-compose.yml up -d db
docker compose -f backend/docker-compose.yml exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d flowstep_db -f /docker-entrypoint-initdb.d/09_goal_management_schema.sql
docker compose -f backend/docker-compose.yml exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d flowstep_db -f /docker-entrypoint-initdb.d/10_goal_management_views.sql
# Opcional:
docker compose -f backend/docker-compose.yml exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d flowstep_db -f /docker-entrypoint-initdb.d/11_goal_management_seeds.sql
```

### Diagrama de las tablas nuevas

```mermaid
erDiagram
    APP_USER ||--o| USER_PREFERENCE : "configura (HU-49)"
    APP_USER ||--o{ AUTH_SESSION : "inicia y cierra sesión (HU-55)"
    APP_USER ||--o{ NOTIFICATION : "recibe (HU-23, HU-25)"
    GOAL ||--o{ NOTIFICATION : "origina alertas"
    GOAL ||--o{ GOAL_STATUS_HISTORY : "pausa, reanuda, archiva"
    GOAL ||--o{ GOAL_DEADLINE_HISTORY : "cambia fecha límite"

    USER_PREFERENCE {
        int user_id PK, FK
        boolean reminders_enabled
        int reminder_minutes_before
        boolean delay_alerts_enabled
        boolean periodic_summary_enabled
        enum summary_frequency
        enum summary_day_of_week
        time summary_time
        enum goals_sort_by
        varchar timezone
    }
    GOAL_STATUS_HISTORY {
        int goal_status_history_id PK
        int goal_id FK
        enum previous_status
        enum new_status
        text reason
        timestamp changed_at
    }
    GOAL_DEADLINE_HISTORY {
        int goal_deadline_history_id PK
        int goal_id FK
        date previous_due_date
        date new_due_date
        text reason
        timestamp changed_at
    }
    NOTIFICATION {
        int notification_id PK
        int user_id FK
        int goal_id FK
        enum type
        varchar title
        text body
        jsonb payload
        date period_start
        date period_end
        timestamp read_at
    }
    AUTH_SESSION {
        uuid session_id PK
        int user_id FK
        timestamp expires_at
        timestamp revoked_at
        varchar user_agent
    }
```

`ACTIVITY` recibe la columna opcional `deletion_reason` (HU-12).

### Cobertura

| Historia | Soporte de base de datos |
| --- | --- |
| HU-12 | Borrado **lógico**: `ACTIVITY.deleted_at` + `deletion_reason`. Un trigger elimina también las sub-actividades y, al restaurar, devuelve solo las que se borraron junto con la actividad padre. Progreso, ritmo, agenda, calendario y cronología ya excluyen actividades eliminadas, y su historial se conserva. |
| HU-23 | `fn_progress_summary(user_id, inicio, fin)` devuelve un JSON con planificadas, completadas, pendientes, tasa de cumplimiento, minutos, días activos, tendencia frente al periodo anterior, serie diaria y desglose por objetivo. `v_pending_periodic_summaries` indica qué resumen corresponde entregar según la frecuencia, día, hora y zona horaria del usuario. Lo entregado se guarda en `NOTIFICATION` (`periodic_summary`). |
| HU-25 | `v_goal_delay_alert`: objetivos **activos** detrás del ritmo, con actividades vencidas o con la fecha límite pasada; incluye la actividad más atrasada, días de retraso, nivel (`warning`/`critical`) y mensaje listo para mostrar. `v_pending_delay_alerts` respeta `delay_alerts_enabled` y evita repetir la alerta el mismo día. |
| HU-32 | `GOAL.status = 'paused'`. El trigger valida la transición y registra `GOAL_STATUS_HISTORY`. Un objetivo pausado no genera alertas ni marca días del calendario como atrasados. |
| HU-33 | `paused → active`. `v_goal_pause_periods` da cada periodo de pausa y sus días, para que el backend desplace la agenda si lo desea. |
| HU-34 | Cambio de `GOAL.due_date` con historial automático en `GOAL_DEADLINE_HISTORY`. Se rechaza una fecha pasada, anterior al inicio o en un objetivo completado/archivado. `v_goal_overview.activities_after_due_date` avisa de actividades que quedan después de la nueva fecha. |
| HU-44 | `v_goal_overview` (una fila por objetivo) y `v_user_goal_summary` (totales por estado, objetivos atrasados y avance global ponderado). |
| HU-45 | `priority_rank` y `sort_position`: activos primero y, dentro de cada estado, el criterio de `goals_sort_by` (por defecto prioridad alta → baja, luego fecha límite). |
| HU-46 | `active/paused/completed → archived`; `closed_at` se fija automáticamente y se limpia al restaurar (`archived → active`). Los archivados salen del calendario y de las alertas. |
| HU-47 | `v_goal_history`: completados y archivados con fecha de cierre, avance, actividades y minutos registrados. |
| HU-48 | `v_goal_overview`: avance, ritmo, minutos dedicados, actividades vencidas, próxima actividad, días restantes y estado de pausa. |
| HU-49 | `USER_PREFERENCE` con CHECKs y validación de zona horaria; `v_user_preferences` devuelve valores por defecto si el usuario aún no guardó nada e incluye la duración de sesión del Sprint 2. |
| HU-50 | `v_calendar_activities` (versión vigente de cada horario, con `is_overdue`) y `v_calendar_day_summary` (un registro por día con `day_status` = `completed`, `pending` u `overdue`). |
| HU-55 | `AUTH_SESSION`: cada login crea una sesión cuyo `session_id` va en el JWT (claim `sid`); cerrar sesión llena `revoked_at`. `v_active_auth_session` responde si el token sigue siendo válido. |

### Transiciones de estado permitidas (trigger `trg_goal_status_before`)

| Desde | Hacia |
| --- | --- |
| `active` | `paused`, `completed`, `archived` |
| `paused` | `active`, `archived` |
| `completed` | `active`, `archived` |
| `archived` | `active` |

Una transición no permitida produce `check_violation` (SQLSTATE `23514`); el backend debe responder 400.
Para guardar un motivo en el historial, ejecutar en la misma transacción
`SELECT set_config('flowstep.change_reason', 'Semana de exámenes', true);` antes del `UPDATE`.

### Indicaciones para el backend

1. **HU-12**: reemplazar `activitiesRepository.remove(...)` por `softDelete`/`softRemove` (y guardar `deletion_reason` si se recibe). El borrado físico elimina en cascada sesiones, horarios e incumplimientos.
2. **HU-32/33/34/46**: basta con actualizar `GOAL.status` o `GOAL.due_date`; historial y `closed_at` los maneja la base. Mapear `23514` a 400.
3. **HU-23/HU-25**: una tarea programada (por ejemplo cada hora) recorre `v_pending_periodic_summaries` y `v_pending_delay_alerts` e inserta en `NOTIFICATION`; la app lee `NOTIFICATION` y marca `read_at`.
4. **HU-55**: en `login`, insertar en `AUTH_SESSION` (con `expires_at` = vencimiento del JWT) y firmar el token con `sid`; en `JwtStrategy.validate`, comprobar `v_active_auth_session`; `POST /auth/logout` llena `revoked_at`.
5. Filtrar siempre por el `user_id` autenticado.

Consultas de ejemplo:

```sql
-- HU-44, HU-45, HU-48
SELECT * FROM v_goal_overview WHERE user_id = $1 ORDER BY sort_position;
SELECT * FROM v_user_goal_summary WHERE user_id = $1;
-- HU-47
SELECT * FROM v_goal_history WHERE user_id = $1 AND status = $2 ORDER BY closed_at DESC;
-- HU-50 (mes visible)
SELECT * FROM v_calendar_day_summary WHERE user_id = $1 AND scheduled_date BETWEEN $2 AND $3;
SELECT * FROM v_calendar_activities WHERE user_id = $1 AND scheduled_date = $2 ORDER BY start_time NULLS LAST;
-- HU-23 (semana actual, lunes a domingo)
SELECT fn_progress_summary($1, date_trunc('week', CURRENT_DATE)::date, date_trunc('week', CURRENT_DATE)::date + 6);
-- HU-25
SELECT * FROM v_goal_delay_alert WHERE user_id = $1 ORDER BY priority_rank, max_days_late DESC;
```

### Demostración

`11_goal_management_seeds.sql` crea `gestion.demo@flowstep.test` (contraseña `Password123!`) con
cinco objetivos: uno activo de prioridad alta con la alerta *"Consumo de APIs" lleva 2 días de retraso*
y una actividad eliminada con su sub-actividad, uno activo con la fecha límite ampliada, uno pausado
(con una pausa anterior ya reanudada), uno archivado y uno completado. También guarda preferencias,
una sesión cerrada y otra vigente, y el resumen semanal de la semana anterior.

### Pruebas

Sobre una base con los scripts aplicados (los seeds no son necesarios):

```powershell
psql -v ON_ERROR_STOP=1 -U postgres -d flowstep_db -f database/tests/goal_management.sql
```

Cubre las 14 historias, incluidos los casos inválidos (transiciones prohibidas, fechas pasadas,
preferencias fuera de catálogo, alertas y resúmenes duplicados, sesiones cerradas o expiradas).
Termina con `ROLLBACK`.

---

## 11. Sprint 5 · Aprendizaje, evaluación y adaptación con IA

Scripts: `12_learning_adaptation_schema.sql`, `13_learning_adaptation_views.sql` y, opcional,
`14_learning_adaptation_seeds.sql`. Implementan los dominios del ER que faltaban: **Knowledge**,
**Resources**, **Assessment** y **AI Adaptation**. Son transaccionales, repetibles y aditivos
(solo agregan las FK reservadas desde el Sprint 2 en `ACTIVITY.origin_recommendation_id` y
`ACTIVITY_SCHEDULE.recommendation_id`, columnas que hoy están vacías).

### Diagrama de las tablas nuevas

```mermaid
erDiagram
    GOAL ||--o{ GOAL_TOPIC : "requiere"
    TOPIC ||--o{ GOAL_TOPIC : ""
    STAGE |o--o{ GOAL_TOPIC : "se trabaja en"
    ACTIVITY ||--o{ ACTIVITY_TOPIC : "trabaja"
    TOPIC ||--o{ ACTIVITY_TOPIC : ""
    APP_USER ||--o{ USER_TOPIC : "dominio medido"
    TOPIC ||--o{ USER_TOPIC : ""
    TOPIC |o--o{ LEARNING_RESOURCE : "agrupa"
    ACTIVITY ||--o{ ACTIVITY_RESOURCE : "usa"
    LEARNING_RESOURCE ||--o{ ACTIVITY_RESOURCE : ""
    APP_USER ||--o{ RESOURCE_PROGRESS : "avanza"
    GOAL ||--o{ GOAL_RESOURCE : "lista de recursos"
    LEARNING_RESOURCE ||--o{ GOAL_RESOURCE : ""
    GOAL ||--o{ ASSESSMENT : "se evalúa"
    ASSESSMENT ||--o{ ASSESSMENT_QUESTION : "contiene"
    ASSESSMENT_QUESTION ||--o{ QUESTION_OPTION : "ofrece"
    ASSESSMENT ||--o{ ASSESSMENT_ATTEMPT : "se responde"
    ASSESSMENT_ATTEMPT ||--o{ ATTEMPT_ANSWER : "registra"
    APP_USER ||--o{ AI_RECOMMENDATION : "recibe"
    GOAL ||--o{ AI_RECOMMENDATION : "sobre"
    AI_RECOMMENDATION ||--o{ REPLAN_PROPOSAL : "propone alternativas"
    REPLAN_PROPOSAL ||--o{ REPLAN_PROPOSAL_ITEM : "detalla cambios"
    AI_RECOMMENDATION |o--o{ ACTIVITY : "origina (origin_recommendation_id)"
    AI_RECOMMENDATION |o--o{ ACTIVITY_SCHEDULE : "reprograma (recommendation_id)"

    AI_RECOMMENDATION {
        int recommendation_id PK
        int user_id FK
        int goal_id FK
        int activity_id FK
        enum type
        varchar alert_level
        text why_suggested
        varchar solution_focus
        jsonb solutions
        jsonb metrics
        enum status
        timestamp responded_at
    }
    REPLAN_PROPOSAL {
        int proposal_id PK
        int recommendation_id FK
        enum proposal_type
        text description
        jsonb changes
        boolean is_recommended
        date new_due_date
        enum status
    }
    REPLAN_PROPOSAL_ITEM {
        int item_id PK
        int proposal_id FK
        int activity_id FK
        enum action
        date new_scheduled_date
        time new_start_time
        time new_end_time
    }
```

### Cobertura

| Historia | Soporte de base de datos |
| --- | --- |
| HU-04 | `AI_RECOMMENDATION` (`type = delay_adjustment`) guarda el diagnóstico y las soluciones; `v_goal_delay_alert` y `v_goal_replan_context` dan los datos de entrada. |
| HU-05 | `LEARNING_RESOURCE` + `v_goal_learning_resources` con `type_label` (`LECTURA`, `VÍDEO`, `PRÁCTICA`, `EJERCICIO`), `icon_name`, `badge_text` y `duration_label`, como los consume la app. |
| HU-08 | `GOAL.due_date` (Sprint 1) con historial y validación (Sprint 3). La propuesta "Más tiempo" guarda `new_due_date`, que no puede estar en el pasado. |
| HU-26 | `v_activity_difficulty`: dificultad máxima/promedio, notas de las sesiones e incumplimientos por "Dificultad con la actividad"; `needs_support` indica cuándo sugerir ayuda. La sugerencia se guarda como `AI_RECOMMENDATION` (`difficulty_support`). |
| HU-27 | `REPLAN_PROPOSAL_ITEM` (`reschedule`/`add`/`keep`). Al aplicarla se crea una nueva versión en `ACTIVITY_SCHEDULE` con `reason = 'ai_adjustment'` y `recommendation_id`. |
| HU-28 | `v_goal_replan_context` (minutos disponibles por semana vs. carga pendiente, `capacity_status`) y `v_replan_item_availability.fits_availability` para cada cambio propuesto. |
| HU-29 | Un trigger impide proponer reprogramar una actividad **completada** o de otro objetivo; `completed_activities_preserved` y `recorded_minutes` muestran lo que se conserva. |
| HU-30 | `why_suggested` es obligatorio; además `solution_focus`, `solutions`, `expected_benefit` y `metrics`. `v_recommendation_history` las muestra con la decisión del usuario. |
| HU-31 | `AI_RECOMMENDATION.status`: `pending` → `accepted` / `rejected` / `expired`, con `responded_at` automático. Una respuesta no se puede cambiar. Rechazar descarta sus propuestas. |
| HU-37 | `TOPIC`, `GOAL_TOPIC`, `USER_TOPIC`; `v_goal_knowledge` (estado `completed` / `current` / `pending`) y `v_goal_knowledge_summary` (`dominant_count`, `total_concepts`, tema actual). |
| HU-38 | `ACTIVITY_RESOURCE` + `v_activity_learning_resources` (recursos directos y de los temas de la actividad). |
| HU-39 | Actividades `learning`/`reinforcement` en `v_learning_activities` y avance por recurso en `RESOURCE_PROGRESS`. |
| HU-40 | `ASSESSMENT`, `ASSESSMENT_QUESTION`, `QUESTION_OPTION` (una sola correcta), `ASSESSMENT_ATTEMPT`, `ATTEMPT_ANSWER`. Se califica contra las preguntas que realmente se mostraron (`v_assessment_attempt_result`). |
| HU-41 | `v_attempt_topic_result` (aciertos por tema; < 60 % = por mejorar). Al enviar el intento, un trigger actualiza `USER_TOPIC.mastery_percentage`. |
| HU-42 | `v_goal_weak_topics` con título sugerido y `has_pending_reinforcement`; el refuerzo es una `ACTIVITY` `reinforcement` vinculada al tema (`ACTIVITY_TOPIC`) y a la recomendación (`origin_recommendation_id`). |
| HU-43 | `v_user_learning_profile.recommended_focus` (`recover_pace`, `reinforce_topics`, `resume_activity`, `create_goal`, `keep_momentum`) y `focus_goal_id`. |
| HU-51 | `REPLAN_PROPOSAL`: una por tipo (`balanced`, `learning`, `time`) y una sola recomendada; `v_replan_proposal_detail` resume cada alternativa. |
| HU-52 | Al marcar una propuesta como `selected`, la recomendación pasa a `accepted` y las demás propuestas a `discarded`. Solo se elige una y solo sobre una recomendación pendiente. |

### Persistencia desde el backend

El backend guarda en estas tablas lo que genera la IA (`backend/src/learning/learning-store.service.ts`),
sin cambiar el contrato de la API. Las respuestas tienen la misma forma que antes; solo se agregan
campos opcionales como `recommendation_id`, `proposal_id` o `attempt_id`.

| Endpoint | Qué guarda o lee |
| --- | --- |
| `GET /goals/:id/knowledge` (HU-37) | La primera vez guarda los temas en `TOPIC`/`GOAL_TOPIC` (vinculados a las etapas por nombre); después los lee de `v_goal_knowledge`, con estado calculado por el avance real. |
| `GET /goals/:id/resources` (HU-05) | La primera vez guarda la lista del objetivo en `LEARNING_RESOURCE` + `GOAL_RESOURCE` (contenido enriquecido en `details`); después la lee de `v_goal_learning_resources`. |
| `GET /activities/:id/resources` (HU-38) | Igual, con `ACTIVITY_RESOURCE`. |
| `GET /goals/:id/evaluation` (HU-40) | Guarda el cuestionario (`ASSESSMENT`, `ASSESSMENT_QUESTION`, `QUESTION_OPTION`) y devuelve los `question_id` reales; reutiliza el que esté sin responder (7 días). |
| `POST /goals/:id/evaluation/submit` (HU-40/41) | Califica **en el servidor** contra las opciones guardadas (no confía en `is_correct` del cliente), guarda `ASSESSMENT_ATTEMPT`/`ATTEMPT_ANSWER` y actualiza `USER_TOPIC`. |
| `POST /goals/:id/reinforcement` (HU-42) | Vincula el refuerzo al tema (`ACTIVITY_TOPIC`) y a una recomendación `knowledge_gap` aceptada (`origin_recommendation_id`). |
| `GET /goals/:id/recommendations`, `GET /goals/personalized-recommendations`, `GET /activities/:id/suggestions` (HU-04/26/30/43) | Guardan cada diagnóstico en `AI_RECOMMENDATION` (explicación y detalle en `details`); se reutiliza durante una hora. La personalizada elige el objetivo con `v_user_learning_profile.focus_goal_id`. |
| `GET /goals/:id/alternatives` (HU-27/28/29/51) | Guarda la recomendación `replan`, sus tres `REPLAN_PROPOSAL` (textos en `presentation`) y el detalle real de cada cambio en `REPLAN_PROPOSAL_ITEM`: "Equilibrada" reprograma las actividades pendientes en las próximas franjas de disponibilidad; "Más aprendizaje" agrega dos refuerzos; "Más tiempo" extiende 14 días desde la fecha límite o desde hoy si ya venció. Se reutilizan durante el día. |
| `POST /goals/:id/alternatives/apply` (HU-52/08) | Aplica exactamente lo guardado (nuevas versiones de `ACTIVITY_SCHEDULE` con `recommendation_id`, refuerzos con `origin_recommendation_id` o nueva fecha límite con historial) y marca la propuesta como `selected`. |
| `POST /goals/:id/alternatives/reject` (HU-31) | Marca la recomendación como `rejected`; un trigger descarta sus propuestas. |

Si la base todavía no tiene estas tablas, cada endpoint responde como antes (solo IA) y registra un
aviso en el log; la app no deja de funcionar. Errores `23514` (check_violation) → 400.

```sql
-- HU-37
SELECT * FROM v_goal_knowledge_summary WHERE goal_id = $1 AND user_id = $2;
SELECT topic_name AS name, knowledge_status AS status FROM v_goal_knowledge WHERE goal_id = $1 ORDER BY sort_order;
-- HU-05, HU-38
SELECT * FROM v_goal_learning_resources WHERE goal_id = $1 AND user_id = $2 ORDER BY is_essential DESC, resource_id;
SELECT * FROM v_activity_learning_resources WHERE activity_id = $1 AND user_id = $2 ORDER BY sort_order;
-- HU-41, HU-42
SELECT * FROM v_goal_weak_topics WHERE goal_id = $1 AND user_id = $2 AND NOT has_pending_reinforcement;
-- HU-27, HU-28, HU-29
SELECT * FROM v_goal_replan_context WHERE goal_id = $1 AND user_id = $2;
-- HU-52
UPDATE "REPLAN_PROPOSAL" SET status = 'selected' WHERE proposal_id = $1;
-- HU-31
UPDATE "AI_RECOMMENDATION" SET status = 'rejected' WHERE recommendation_id = $1 AND user_id = $2;
-- HU-43
SELECT * FROM v_user_learning_profile WHERE user_id = $1;
```

### Demostración

`14_learning_adaptation_seeds.sql` crea `aprendizaje.demo@flowstep.test` (contraseña `Password123!`)
con el objetivo **Docker y Despliegue** de los ejemplos de `docs/api_contract.md`: 5 conocimientos
(2 dominados, Compose en curso), 5 recursos, una evaluación respondida (50 %, con Compose y
Volúmenes por mejorar), un refuerzo agregado por una recomendación aceptada, una recomendación
rechazada y una recomendación pendiente por retraso con sus tres alternativas (todas dentro de la
disponibilidad de lunes a viernes de 18:00 a 20:00).

### Pruebas

```powershell
psql -v ON_ERROR_STOP=1 -U postgres -d flowstep_db -f database/tests/learning_adaptation.sql
```

Cubre las 18 historias con casos válidos e inválidos y termina con `ROLLBACK`.

---

## 12. Base de datos en la nube (Supabase)

La base puede alojarse en **Supabase**, que es PostgreSQL administrado: se usan los mismos scripts,
triggers y vistas, y el backend se conecta igual con TypeORM. Así todo el equipo trabaja contra una
misma base en línea y ya no hace falta Docker para la base.

1. Crear un proyecto en [supabase.com](https://supabase.com) (plan gratuito). Región sugerida: *South America (São Paulo)*. Guardar la contraseña de la base.
2. En **Connect**, copiar la cadena de **Session pooler** (puerto 5432; funciona en redes solo IPv4).
3. En `backend/.env`:
   ```env
   DATABASE_URL=postgresql://postgres.xxxxxxxx:TU_CONTRASEÑA@aws-0-sa-east-1.pooler.supabase.com:5432/postgres
   DB_SSL=true
   ```
   Si la contraseña tiene caracteres como `@`, `#` o `/`, codificarlos (por ejemplo `@` → `%40`).
4. Crear las tablas desde `backend/`:
   ```powershell
   npm run db:setup:demo     # esquema + datos de demostración
   # o: npm run db:setup     # solo esquema
   # y para validar: npm run db:setup -- --seeds --tests
   ```
   El script aplica los SQL numerados en orden hasta `18` (omite archivos `*_seeds.sql` salvo que se use `--seeds`) y luego `cloud/cloud_setup.sql`, que fija la zona horaria
   `America/La_Paz` y retira el acceso público de la API REST de Supabase (roles `anon` y
   `authenticated`) activando RLS. El backend se conecta como `postgres`, así que no le afecta.
5. **Para actualizar una base que ya existe** (por ejemplo, después de traer cambios de `database/`),
   volver a ejecutar `npm run db:setup`: los scripts se pueden repetir, no borran ni duplican datos.
6. Iniciar el backend como siempre (`npm run start:dev`). Para volver a Docker local, comentar
   `DATABASE_URL` y `DB_SSL`.

**No subir `.env` al repositorio**: la cadena incluye la contraseña. Cada integrante copia la misma
`DATABASE_URL` en su propio `.env`.
