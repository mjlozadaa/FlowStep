# FlowStep

**Tu plan de aprendizaje, a tu ritmo.**

FlowStep es una app móvil que convierte una meta de aprendizaje en un plan por etapas y actividades, ajustado al tiempo que de verdad tienes. Cuando te atrasas, Flow (el asistente con IA de la app) te dice por qué y te propone cómo reajustar el plan sin perder lo que ya avanzaste.

Proyecto de la materia Taller de Sistemas de Información.

---

## Qué hace

| Funcionalidad | Descripción |
|---|---|
| **Crear una meta** | Escribes lo que quieres aprender con tus palabras y eliges la prioridad y la fecha límite. |
| **Disponibilidad real** | Eliges los días, la franja horaria y la duración de cada sesión. El plan se arma con eso. |
| **Plan generado con IA** | Flow divide la meta en etapas, actividades y conocimientos clave (Google Gemini). |
| **Calendario y agenda** | Muestra las sesiones de la semana con su estado: pendiente, completada o atrasada. |
| **Registro de actividades** | Al terminar una actividad registras el tiempo dedicado y las dificultades que tuviste. |
| **Aprender** | Recursos recomendados por tema (lecturas, videos de YouTube y prácticas) y conocimientos dominados. |
| **Evaluaciones** | Preguntas por tema. Los resultados marcan qué temas dominas y sugieren refuerzo. |
| **Alertas de retraso** | Detecta las actividades atrasadas y compara tu ritmo real con el esperado. |
| **Recomendaciones explicadas** | Flow explica por qué sugiere un ajuste, qué busca resolver y qué beneficio tiene. |
| **Replanificación** | Propone alternativas (redistribuir, añadir refuerzo o extender la fecha) sin perder el trabajo hecho. |
| **Progreso y resumen semanal** | Avance por objetivo y por etapa, evolución en el tiempo y resumen de la semana. |
| **Recordatorios** | Avisos de las sesiones programadas y un resumen semanal en el celular. |

---

## Arquitectura

```
┌──────────────────────┐      HTTPS / JSON + JWT      ┌──────────────────────┐      ┌──────────────────┐
│  App móvil (Expo)    │  ─────────────────────────▶  │  API REST (NestJS)   │ ───▶ │  PostgreSQL      │
│  React Native + TS   │                              │  TypeORM · Swagger   │      │  tablas + vistas │
└──────────────────────┘                              └──────────┬───────────┘      └──────────────────┘
                                                                 │
                                                     ┌───────────┴───────────┐
                                                     │ Google Gemini (planes,│
                                                     │ recomendaciones)      │
                                                     │ YouTube Data API      │
                                                     │ (videos recomendados) │
                                                     └───────────────────────┘
```

| Capa | Tecnología |
|---|---|
| App móvil | Expo SDK 58, React Native 0.88, React 19, Expo Router, TypeScript |
| Backend | NestJS 12, TypeORM, Passport JWT, class-validator, Swagger / OpenAPI |
| Base de datos | PostgreSQL 15 (Docker en local; Supabase u otro PostgreSQL en la nube) |
| IA | Google Gemini (`@google/genai`) |
| Despliegue | Render (`render.yaml`) |

El progreso de objetivos y etapas no se guarda en columnas. Se calcula con vistas SQL, por ejemplo `v_goal_delay_alert`, `v_goal_pace` y `v_activity_timeline`.

---

## Estructura del repositorio

```
FlowStep/
├── mobile/        App móvil (Expo + Expo Router). Pantallas en src/app
├── backend/       API REST en NestJS (auth, users, goals, stages, activities,
│                  availability, learning, ai)
├── database/      Scripts SQL en orden: esquema, vistas, datos demo y pruebas
├── docs/          Contrato de la API, resúmenes por sprint y colección de Postman
└── render.yaml    Configuración de despliegue del backend en Render
```

---

## Cómo ejecutarlo en local

### Requisitos

- Node.js 22 o superior
- Docker Desktop (para la base de datos local)
- Expo Go en el celular, o un emulador de Android o iOS
- Una clave de [Google AI Studio](https://aistudio.google.com/) para Gemini
- Opcional: una clave de YouTube Data API v3. Sin ella, la app ofrece una búsqueda en YouTube en lugar de un video concreto.

### 1. Base de datos

```bash
cd backend
docker compose up -d
```

Esto levanta PostgreSQL 15 en el puerto **5433** de tu equipo. La primera vez ejecuta los scripts de `database/`.

### 2. Backend

```bash
cd backend
cp .env.example .env      # completa los valores (ver tabla abajo)
npm install
npm run db:setup:demo     # esquema, vistas y datos de demostración
npm run start:dev
```

La API queda en `http://localhost:3000` y la documentación Swagger en **`http://localhost:3000/api/docs`**.

| Variable | Para qué sirve |
|---|---|
| `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, `DB_NAME` | Conexión a PostgreSQL local (puerto `5433` con Docker). |
| `DATABASE_URL`, `DB_SSL` | Conexión a una base en la nube. Si `DATABASE_URL` tiene valor, reemplaza a las anteriores. |
| `JWT_SECRET` | Secreto para firmar los tokens. Usa uno largo y aleatorio. |
| `GEMINI_API_KEY` | Clave de Google AI Studio. |
| `YOUTUBE_API_KEY` | Opcional, para recomendar videos concretos. |
| `APP_TIMEZONE` | Zona horaria de la app (`America/La_Paz`). |

Otros comandos útiles del backend:

```bash
npm run db:setup             # solo esquema y vistas, sin datos demo
npm run db:setup -- --tests  # además ejecuta las pruebas SQL de database/tests
npm test                     # pruebas unitarias
npm run test:e2e             # pruebas end-to-end
npm run lint
```

### 3. App móvil

```bash
cd mobile
cp .env.example .env
npm install
npx expo start
```

En `mobile/.env`, `EXPO_PUBLIC_API_URL` debe apuntar al backend:

| Dónde pruebas | Valor |
|---|---|
| Navegador web o simulador de iOS | `http://localhost:3000` |
| Emulador de Android Studio | `http://10.0.2.2:3000` |
| Celular con Expo Go | `http://<IP-de-tu-PC>:3000` (misma red Wi-Fi) |
| Backend desplegado | la URL pública de Render |

Desde la consola de Expo puedes abrir la app en Expo Go (escaneando el QR), en un emulador o en el navegador (`w`).

---

## Despliegue

El backend se despliega en **Render** con [`render.yaml`](render.yaml), en un servicio web Node con health check en `/api/docs`. En el panel de Render hay que cargar a mano estas variables:

- `DATABASE_URL` (con `DB_SSL=true`, que ya viene en el archivo)
- `GEMINI_API_KEY`
- `YOUTUBE_API_KEY` (opcional)

`JWT_SECRET` lo genera Render automáticamente.

Para preparar la base en la nube, configura `DATABASE_URL` en `backend/.env` y ejecuta `npm run db:setup` (o `db:setup:demo` si quieres datos de ejemplo). También existe `database/cloud/cloud_setup.sql`.

---

## Documentación

- [Contrato de la API](docs/api_contract.md): endpoints, autenticación y formato de errores.
- [Base de datos](database/README.md): modelo entidad-relación, vistas y scripts por sprint.
- Resúmenes de cada sprint en [`docs/`](docs/), por ejemplo el del [backend del Sprint 5](docs/backend_sprint_5_summary.md).
- [Colección de Postman](docs/FlowStep_Sprint3_Postman_Collection.json).
- Swagger en vivo: `/api/docs` en el backend.

---

## Equipo

<!-- Completa con los integrantes y sus roles -->
| Integrante | Rol |
|---|---|
|María Jesús Lozada | Backend |
|Katherine Montaño Mejía | Base de Datos |
|Flora Ortiz | Frontend |
