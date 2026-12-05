<div align="center">

# Tbibi

**One platform for patients, doctors and the front desk.**

Book a doctor, keep every medical record in one place, talk to your care team,
and give doctors an AI assistant that actually knows the patient file.

![Go](https://img.shields.io/badge/Go-1.24-00ADD8?logo=go&logoColor=white)
![Expo](https://img.shields.io/badge/Expo-54-000020?logo=expo&logoColor=white)
![React Native](https://img.shields.io/badge/React%20Native-0.81-61DAFB?logo=react&logoColor=black)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15-4169E1?logo=postgresql&logoColor=white)
![Qdrant](https://img.shields.io/badge/Qdrant-vector%20search-DC244C)
![iOS · Android · Web](https://img.shields.io/badge/iOS%20·%20Android%20·%20Web-one%20codebase-4F46E5)

[Features](#features) · [AI](#ai) · [Architecture](#architecture) · [Quick start](#quick-start) · [Security](#security)

</div>

<br>

![The doctor's weekly calendar in Tbibi](apps/mobile/assets/images/tbibi_app_photo.png)

## Why Tbibi

Healthcare software is usually three separate tools: a booking site for patients, a
practice manager for doctors, and a shared drive full of scans. Tbibi (*"my doctor"* in
Arabic) puts them in one app, in **English, French and Arabic**, on **iOS, Android and
the web** from a single codebase.

One account can hold several roles. A doctor is also a patient somewhere, so the app
lets you switch between **Patient**, **Doctor** and **Receptionist** without logging out.

## Features

### For patients

- **Find a doctor** by name, specialty or location, on a map, sorted by distance, filtered
  by consultation fee and accepted insurance.
- **Describe your symptoms** in plain words and get pointed to the right specialty, with
  matching doctors nearby.
- **Book, reschedule and cancel** appointments against the doctor's real availability.
- **Health profile**: medical history, medications and vaccinations.
- **Medical records**: folders, upload, preview, rename, bulk download, with a full
  history of every change.
- **You decide who sees what**: share individual files, or grant and revoke a doctor's
  access to your records. Doctors have to request consent.
- **Follow doctors** and read their posts in a health feed.

### For doctors

- **Calendar and weekly schedule** with availability slots, personal events and conflict
  detection.
- **Appointment reports** written after each visit, and a searchable report library.
- **Patient files**: history, medications, shared documents and clinical uploads,
  including **DICOM** imaging previews.
- **AI clinical assistant** over the patient's record (see [AI](#ai)).
- **Referrals** to other doctors.
- **Dashboard** with appointment and patient statistics.
- **Publishing**: write posts, with images, likes and comments.
- **Staff management**: browse the receptionist talent pool, send hiring proposals,
  negotiate by message, hire and dismiss, with employment history kept.

### For receptionists

- **Front desk tools**: register walk-in patients and book on behalf of the doctor.
- **Patient directory** for the practice they are assigned to.
- **Job offers**: receive proposals from doctors and manage work experience.

### For everyone

- **Real-time messaging** over WebSocket, with image sharing.
- **Three languages**, including right-to-left Arabic.
- **Email verification** and password reset.

## AI

All AI runs inside the Go backend. There is no separate Python service.

**Clinical assistant.** A doctor opens a chat, picks a patient, and asks a question. An
agent gathers what it needs through tools and answers with a structured summary: patient
snapshot, alerts by severity, clinical assessment, recommended actions, and what is
missing from the file.

| Tool | What it reads |
|---|---|
| Patient info | Demographics and profile |
| Appointments | Visit history with this doctor |
| Appointment reports | The full text of each visit report |
| Medical history | Documented conditions |
| Medications | Current and past prescriptions |
| Documents | Files in the patient's record |
| Record search | Semantic search over the content of those files |

Every tool checks that the doctor really has a care relationship with the patient before
it returns anything. The assistant answers in the language of the question.

**Document pipeline.** Uploaded records are read (PDF text, DOCX, plain text, and OCR in
English, French and Arabic for scans and images), split into meaning-preserving chunks,
embedded, and indexed in Qdrant, scoped per patient. A per-file flag decides whether a
record is indexed at all.

**Symptom analysis.** Free-text symptoms are mapped to one of a fixed list of medical
specialties, then handed to the regular doctor search, so the model can only ever suggest
a specialty that exists on the platform.

## Architecture

```mermaid
flowchart LR
    subgraph Clients
        A[iOS / Android<br>Expo + React Native]
        B[Web<br>React Native Web]
    end

    A & B -->|REST + WebSocket| API

    subgraph API[Go API · Gin]
        H[Handlers] --> S[Services]
        S --> AG[AI agent + tools]
        S --> ING[Document ingestion]
    end

    S --> PG[(PostgreSQL)]
    S --> S3[(AWS S3<br>encrypted files)]
    AG --> QD[(Qdrant)]
    ING --> QD
    AG --> LLM[OpenAI]
    ING --> LLM
```

| Layer | Stack |
|---|---|
| **App** | Expo 54, React Native 0.81, React 19, TypeScript, Expo Router, NativeWind, i18next |
| **Maps** | react-native-maps on mobile, Leaflet on web |
| **API** | Go 1.24, Gin, pgx, gorilla/websocket, JWT |
| **AI** | OpenAI (chat and embeddings), agent-sdk-go, Qdrant, tiktoken, Tesseract OCR |
| **Data** | PostgreSQL (42 tables, migrated on startup), AWS S3 with server-side encryption |
| **Quality** | Unit and integration tests with testcontainers, golangci-lint, GitHub Actions |

```
.
├── apps/mobile/            # Expo app: iOS, Android and web
│   ├── app/                # Screens (file-based routing)
│   ├── src/features/       # appointments, chat, chatbot, feed, records, reports,
│   │                       # search, staff, receptionist, settings, auth
│   └── lib/                # API client, i18n, secure storage
├── backend_go/
│   └── pkg/
│       ├── handlers/       # HTTP layer
│       ├── services/       # Business logic
│       ├── features/       # chatbot (agent, tools, ingestion), symptom search
│       ├── middleware/     # Auth, roles, CSRF
│       └── database/       # Schema and migrations
└── docker-compose.yml      # Qdrant
```

The API exposes 130+ endpoints across authentication, appointments, calendar, medical
records, consent, sharing, messaging, feed, staff and AI.

## Quick start

You need **Go 1.24+**, **Node.js 20+**, **PostgreSQL 15+** and **Docker**. For document
ingestion, install `poppler` and `tesseract` (`brew install poppler tesseract tesseract-lang`).

```bash
# 1. Vector store
docker compose up -d

# 2. Database
createdb tbibi_app

# 3. API (http://localhost:3001)
cd backend_go
cp .env.go.example .env        # set the JWT secrets; add OPENAI_API_KEY for the AI features
go run main.go                 # tables are created on first start

# 4. App
cd ../apps/mobile
cp .env.example .env
npm install
npm run web                    # or: npm run ios / npm run android
```

S3, SMTP and OpenAI are optional for a first run. Without them, file storage, email
verification and the AI features are unavailable, and everything else works.

### Tests

```bash
cd backend_go
go test -short -race ./pkg/handlers/... ./pkg/services/...   # unit, no database
go test -race ./...                                          # integration, needs Docker
```

## Security

Medical data is the whole product, so access control is part of every feature.

- **Authentication**: short-lived access tokens with refresh tokens, stored in HttpOnly
  cookies on web and in the device keychain on mobile. Passwords are hashed with bcrypt.
- **Roles**: every route is guarded by role (patient, doctor, receptionist), and the token
  records which role is currently active.
- **CSRF protection** on cookie-authenticated requests, with origin allow-lists for CORS
  and WebSocket.
- **Consent**: a doctor sees a patient's records only after the patient grants access,
  and access can be revoked at any time.
- **Uploads**: file type is verified from the content, not the extension. Only PDF, DOCX,
  images and DICOM are accepted, within size limits, and filenames are sanitised.
- **Storage**: files are encrypted at rest in S3 (AES-256 or KMS) and served through
  short-lived signed URLs.
- **Audit trail**: every change to a medical record is kept in its history.

## Status

Tbibi is under active development and is not certified for clinical use. The AI assistant
supports a doctor's review of a patient file. It does not replace clinical judgement.
