# Flashcards App API Documentation

Type-safe flashcard application for students with JWT cookie authentication, collections, flashcards (front/back text + optional images), and study test mode using Express 5, TypeScript, Drizzle ORM (PostgreSQL), Zod, Multer, and Tailwind CSS + daisyUI.

## Project Structure

```
├── .env                       ← DATABASE_URL, PORT, JWT_SECRET, NODE_ENV
├── drizzle.config.ts          ← Drizzle Kit configuration
├── package.json
├── tsconfig.json              ← Server TypeScript config
├── tsconfig.client.json       ← Client TypeScript config
├── uploads/                   ← Uploaded card images land here (served at /uploads)
├── public/                    ← Static HTML pages, CSS, and compiled client JS
│   ├── css/
│   │   └── theme.css          ← Custom theme & design tokens
│   ├── js/                    ← Compiled client & shared TS output
│   ├── index.html             ← Dashboard (collections list, create/rename/delete)
│   ├── login.html             ← User sign-in form
│   ├── register.html          ← User registration form
│   ├── collection.html        ← Single collection view (cards CRUD + image upload)
│   └── test.html              ← Interactive flashcard study / test mode
└── src/
    ├── index.ts               ← Server entry point (HTTP server + Socket.IO)
    ├── app.ts                 ← Express app setup (middleware, static files, routes, error handler) + Socket.IO server (live presence & study activity)
    ├── seed.ts                ← Demo user, collections, and flashcards
    ├── db/
    │   ├── index.ts           ← PostgreSQL pool & Drizzle instance
    │   └── schema.ts          ← Drizzle tables (users, collections, flashcards)
    ├── lib/
    │   ├── env.ts             ← Validated environment variables
    │   ├── errors.ts          ← ApplicationError subclasses (401, 403, 404, 409, 422)
    │   ├── mappers.ts         ← DB row → DTO mappers
    │   ├── ownership.ts       ← requireOwnedCollection, requireOwnedFlashcard
    │   └── upload.ts          ← Multer disk storage & image cleanup helpers
    ├── middleware/
    │   ├── checkAuth.ts       ← JWT cookie verification → req.user
    │   ├── validate.ts        ← Zod body & params validation middleware
    │   └── errorHandler.ts    ← Centralized error response handler
    ├── routes/
    │   ├── auth.routes.ts     ← Register, login, logout, me
    │   ├── collections.routes.ts ← Collections CRUD
    │   └── flashcards.routes.ts  ← Flashcards CRUD (with image uploads)
    ├── validation-schemas/
    │   ├── auth.ts            ← Zod schemas for auth & JWT payload
    │   ├── collections.ts     ← Zod schemas for collections & params
    │   └── flashcards.ts      ← Zod schemas for flashcards & params
    ├── shared/
    │   └── types.ts           ← Shared DTO, error response, & Socket.IO event interfaces
    ├── types/
    │   └── express.d.ts       ← Express Request augmentation (req.user)
    └── client/                ← Frontend TypeScript sources
└── tests/                     ← Vitest integration tests
    ├── helpers.ts             ← Test app, auth user factory, DB cleanup helpers
    ├── auth.test.ts           ← Auth integration tests
    └── collections.test.ts    ← Collections integration tests
```

## Packages

```bash
npm install bcrypt cookie-parser drizzle-orm express jsonwebtoken multer pg socket.io zod
npm install -D @types/bcrypt @types/cookie-parser @types/express @types/jsonwebtoken @types/multer @types/node @types/pg drizzle-kit supertest @types/supertest typescript vitest
```

---

## Database Schema (`src/db/schema.ts`)

### `users`
- `id`: `serial` (Primary Key)
- `email`: `text` (not null, unique)
- `password_hash`: `text` (not null, bcrypt hashed)
- `created_at`: `timestamp` (with timezone, default `now()`, not null)

### `collections`
- `id`: `serial` (Primary Key)
- `user_id`: `integer` (not null, references `users.id` with `onDelete: "cascade"`)
- `title`: `text` (not null)
- `created_at`: `timestamp` (with timezone, default `now()`, not null)

### `flashcards`
- `id`: `serial` (Primary Key)
- `collection_id`: `integer` (not null, references `collections.id` with `onDelete: "cascade"`)
- `front_text`: `text` (not null)
- `front_image_path`: `text` (nullable, uploaded filename)
- `back_text`: `text` (not null)
- `back_image_path`: `text` (nullable, uploaded filename)
- `created_at`: `timestamp` (with timezone, default `now()`, not null)
- `updated_at`: `timestamp` (with timezone, default `now()`, not null)

---

## Frontend Architecture & Conventions

- **Static Serving**: Express serves `public/` at `/` and `uploads/` at `/uploads`.
- **Client TypeScript**: Client scripts in `src/client/` compile to `public/js/` via `tsconfig.client.json`.
- **Auth Cookie**: Authentication uses an `HttpOnly` JWT cookie named `flashcards_token` (7-day expiry).
- **Error Format**: All API errors return `{ "error": string, "details"?: unknown }`.

---

## Page Routes (`public/`)

| Method | Path | Description |
|---|---|---|
| `GET` | `/` (`index.html`) | User collections dashboard (create, rename, delete collections) |
| `GET` | `/login.html` | User sign-in form |
| `GET` | `/register.html` | User registration form |
| `GET` | `/collection.html?id=:collectionId` | Collection detail view with flashcards list, create/edit/delete modals, and image uploads |
| `GET` | `/test.html?id=:collectionId` | Interactive flashcard study & test mode for a collection |

---

## Detailed API Routes

---

### 1. Auth Routes (`/api/auth`)

#### POST `/api/auth/register`

Register a new user account. Automatically sets the `flashcards_token` HTTP-only JWT cookie upon success.

- **Content-Type**: `application/json`
- **Auth**: None

**Request Body:**

| Field | Type | Required | Description |
|---|---|---|---|
| `email` | string | Yes | Valid email format (trimmed, converted to lowercase) |
| `password` | string | Yes | Min 6 characters, max 128 characters |

```json
{
  "email": "student@example.com",
  "password": "password123"
}
```

**Success Response (201 Created):**

*Sets Cookie: `flashcards_token=<jwt>; HttpOnly; SameSite=Lax; Max-Age=604800`*

```json
{
  "user": {
    "id": 1,
    "email": "student@example.com",
    "createdAt": "2026-11-23T12:00:00.000Z"
  }
}
```

**Error Response (409 Conflict):**

```json
{
  "error": "Email is already registered"
}
```

**Error Response (422 Unprocessable Entity):**

```json
{
  "error": "Invalid request body",
  "details": {
    "errors": [],
    "properties": {
      "password": {
        "errors": ["Password must be at least 6 characters"]
      }
    }
  }
}
```

---

#### POST `/api/auth/login`

Authenticate with email and password. Sets the `flashcards_token` HTTP-only JWT cookie valid for 7 days.

- **Content-Type**: `application/json`
- **Auth**: None

**Request Body:**

```json
{
  "email": "student@example.com",
  "password": "password123"
}
```

**Success Response (200 OK):**

*Sets Cookie: `flashcards_token=<jwt>; HttpOnly; SameSite=Lax; Max-Age=604800`*

```json
{
  "user": {
    "id": 1,
    "email": "student@example.com",
    "createdAt": "2026-11-23T12:00:00.000Z"
  }
}
```

**Error Response (401 Unauthorized):**

```json
{
  "error": "Invalid email or password"
}
```

---

#### POST `/api/auth/logout`

Clear the `flashcards_token` authentication cookie.

- **Content-Type**: Any
- **Auth**: None

**Success Response (200 OK):**

*Clears Cookie: `flashcards_token`*

```json
{
  "ok": true
}
```

---

#### GET `/api/auth/me`

Fetch the currently authenticated user's profile from the `flashcards_token` cookie.

- **Content-Type**: None
- **Auth**: Required (`flashcards_token` cookie)

**Success Response (200 OK):**

```json
{
  "user": {
    "id": 1,
    "email": "student@example.com",
    "createdAt": "2026-11-23T12:00:00.000Z"
  }
}
```

**Error Response (401 Unauthorized):**

```json
{
  "error": "Authentication required"
}
```

---

### 2. Collections Routes (`/api/collections`)

All collection routes require authentication (`flashcards_token` cookie) and are scoped to the authenticated user.

#### GET `/api/collections`

List all collections owned by the authenticated user, ordered newest first, including `cardCount` for each collection.

- **Auth**: Required (`flashcards_token` cookie)

**Success Response (200 OK):**

```json
{
  "collections": [
    {
      "id": 1,
      "userId": 1,
      "title": "Biology Chapter 1",
      "cardCount": 12,
      "createdAt": "2026-11-23T12:00:00.000Z"
    }
  ]
}
```

---

#### GET `/api/collections/:collectionId`

Retrieve a single collection owned by the authenticated user, including its `cardCount`.

- **URL Params**: `collectionId` (positive integer)
- **Auth**: Required (`flashcards_token` cookie)

**Success Response (200 OK):**

```json
{
  "collection": {
    "id": 1,
    "userId": 1,
    "title": "Biology Chapter 1",
    "cardCount": 12,
    "createdAt": "2026-11-23T12:00:00.000Z"
  }
}
```

**Error Response (404 Not Found):**

```json
{
  "error": "Collection not found"
}
```

**Error Response (422 Unprocessable Entity):**

```json
{
  "error": "Invalid route parameters",
  "details": {
    "errors": [],
    "properties": {
      "collectionId": {
        "errors": ["Invalid collection ID"]
      }
    }
  }
}
```

---

#### POST `/api/collections`

Create a new flashcard collection for the authenticated user.

- **Content-Type**: `application/json`
- **Auth**: Required (`flashcards_token` cookie)

**Request Body:**

| Field | Type | Required | Description |
|---|---|---|---|
| `title` | string | Yes | Trimmed, min 1 character, max 100 characters |

```json
{
  "title": "Organic Chemistry"
}
```

**Success Response (201 Created):**

```json
{
  "collection": {
    "id": 2,
    "userId": 1,
    "title": "Organic Chemistry",
    "cardCount": 0,
    "createdAt": "2026-11-23T12:05:00.000Z"
  }
}
```

**Error Response (422 Unprocessable Entity):**

```json
{
  "error": "Invalid request body",
  "details": {
    "errors": [],
    "properties": {
      "title": {
        "errors": ["Title is required"]
      }
    }
  }
}
```

---

#### PATCH `/api/collections/:collectionId`

Rename an existing collection owned by the authenticated user.

- **Content-Type**: `application/json`
- **URL Params**: `collectionId` (positive integer)
- **Auth**: Required (`flashcards_token` cookie)

**Request Body:**

| Field | Type | Required | Description |
|---|---|---|---|
| `title` | string | Yes | Trimmed, min 1 character, max 100 characters |

```json
{
  "title": "Organic Chemistry II"
}
```

**Success Response (200 OK):**

```json
{
  "collection": {
    "id": 2,
    "userId": 1,
    "title": "Organic Chemistry II",
    "cardCount": 0,
    "createdAt": "2026-11-23T12:05:00.000Z"
  }
}
```

**Error Response (404 Not Found):**

```json
{
  "error": "Collection not found"
}
```

---

#### DELETE `/api/collections/:collectionId`

Delete a collection owned by the authenticated user. Cascades to all flashcards in the collection and deletes their uploaded image files from disk.

- **URL Params**: `collectionId` (positive integer)
- **Auth**: Required (`flashcards_token` cookie)

**Success Response (200 OK):**

```json
{
  "ok": true
}
```

**Error Response (404 Not Found):**

```json
{
  "error": "Collection not found"
}
```

---

### 3. Flashcards Routes (`/api/collections/:collectionId/cards`)

All flashcard routes require authentication (`flashcards_token` cookie) and verify that the parent collection belongs to the authenticated user.

#### GET `/api/collections/:collectionId/cards`

List all flashcards in a collection, ordered by `id` ascending.

- **URL Params**: `collectionId` (positive integer)
- **Auth**: Required (`flashcards_token` cookie)

**Success Response (200 OK):**

```json
{
  "cards": [
    {
      "id": 1,
      "collectionId": 1,
      "frontText": "What is the powerhouse of the cell?",
      "frontImageUrl": "/uploads/seed-mitochondria.jpg",
      "backText": "Mitochondria",
      "backImageUrl": null,
      "createdAt": "2026-11-23T12:00:00.000Z",
      "updatedAt": "2026-11-23T12:00:00.000Z"
    }
  ]
}
```

**Error Response (404 Not Found):**

```json
{
  "error": "Collection not found"
}
```

---

#### POST `/api/collections/:collectionId/cards`

Create a new flashcard in a collection with optional front and back images. If validation or ownership checks fail, any uploaded files are automatically cleaned up.

- **Content-Type**: `multipart/form-data` (or `application/json` when no images are attached)
- **URL Params**: `collectionId` (positive integer)
- **Auth**: Required (`flashcards_token` cookie)

**Request Body (Form Fields / JSON):**

| Field | Type | Required | Description |
|---|---|---|---|
| `frontText` | string | Yes | Trimmed, min 1 character, max 2000 characters |
| `backText` | string | Yes | Trimmed, min 1 character, max 2000 characters |
| `frontImage` | file | No | Image file (JPEG, PNG, WebP, GIF; max 5MB) |
| `backImage` | file | No | Image file (JPEG, PNG, WebP, GIF; max 5MB) |

**Success Response (201 Created):**

```json
{
  "card": {
    "id": 2,
    "collectionId": 1,
    "frontText": "Where does photosynthesis occur?",
    "frontImageUrl": "/uploads/a1b2c3d4-e5f6-7890-abcd-ef1234567890.jpg",
    "backText": "Chloroplast",
    "backImageUrl": null,
    "createdAt": "2026-11-23T12:10:00.000Z",
    "updatedAt": "2026-11-23T12:10:00.000Z"
  }
}
```

**Error Response (400 Bad Request - Multer):**

```json
{
  "error": "Image file exceeds 5MB limit"
}
```

**Error Response (422 Unprocessable Entity):**

```json
{
  "error": "Invalid request body",
  "details": {
    "errors": [],
    "properties": {
      "frontText": {
        "errors": ["Front text is required"]
      }
    }
  }
}
```

---

#### PATCH `/api/collections/:collectionId/cards/:cardId`

Update a flashcard's text, replace its front/back images, or remove existing images. At least one field, removal flag, or uploaded image must be provided. Old replaced/removed images are deleted from disk.

- **Content-Type**: `multipart/form-data` (or `application/json`)
- **URL Params**: `collectionId` (positive integer), `cardId` (positive integer)
- **Auth**: Required (`flashcards_token` cookie)

**Request Body (Form Fields / JSON - All Optional, at least one required):**

| Field | Type | Description |
|---|---|---|
| `frontText` | string | Updated front text (min 1, max 2000 chars) |
| `backText` | string | Updated back text (min 1, max 2000 chars) |
| `frontImage` | file | New front image (replaces existing front image) |
| `backImage` | file | New back image (replaces existing back image) |
| `removeFrontImage` | boolean \| `"true"` \| `"false"` | Set `true` to remove existing front image |
| `removeBackImage` | boolean \| `"true"` \| `"false"` | Set `true` to remove existing back image |

**Success Response (200 OK):**

```json
{
  "card": {
    "id": 2,
    "collectionId": 1,
    "frontText": "Where does photosynthesis occur in plant cells?",
    "frontImageUrl": null,
    "backText": "Chloroplast",
    "backImageUrl": null,
    "createdAt": "2026-11-23T12:10:00.000Z",
    "updatedAt": "2026-11-23T12:15:00.000Z"
  }
}
```

**Error Response (404 Not Found):**

```json
{
  "error": "Flashcard not found"
}
```

**Error Response (422 Unprocessable Entity):**

```json
{
  "error": "At least one field or image must be provided"
}
```

---

#### DELETE `/api/collections/:collectionId/cards/:cardId`

Delete a flashcard from a collection and remove its uploaded front/back image files from disk.

- **URL Params**: `collectionId` (positive integer), `cardId` (positive integer)
- **Auth**: Required (`flashcards_token` cookie)

**Success Response (200 OK):**

```json
{
  "ok": true
}
```

**Error Response (404 Not Found):**

```json
{
  "error": "Flashcard not found"
}
```

---

## Real-Time Features (Socket.IO)

Live student presence and test-completion activity notifications using **Socket.IO**

### Server Setup (`src/index.ts` & `src/ws.ts`)

- Wrap the Express `app` in Node's `http.createServer(app)` and attach `new Server<ClientToServerEvents, ServerToClientEvents>(httpServer)` from `socket.io`.
- Shared event/payload types are defined in `src/shared/types.ts` (`StudyPresencePayload`, `StudyActivityPayload`, `StudyFinishPayload`, `ServerToClientEvents`, `ClientToServerEvents`).

### Socket Events

| Event | Direction | Trigger | Payload |
|---|---|---|---|
| `study:presence` | Server → All Clients | On client `connection` and `disconnect` | `{ "count": number }` |
| `study:finish` | Client → Server | When a student completes a test session (`showSummary`) | `{ "accuracy": number, "collectionTitle": string }` |
| `study:activity` | Server → Other Clients | When server receives a valid `study:finish` event | `{ "text": string }` |

### Event Details

#### `study:presence` (Server → All Clients)
- Emits the current number of connected sockets (`io.sockets.sockets.size`) whenever a user connects or disconnects.
- Frontend displays `"<count> online"` in the navbar (`#study-online`).

#### `study:finish` (Client → Server)
- Sent from `test.html` when the user reaches the test summary screen.
- **Server Validation**:
  - `accuracy` must be a finite `number` (clamped to `0`–`100` and rounded).
  - `collectionTitle` must be a `string` (trimmed, max `80` chars, fallback `"a deck"`).
  - Invalid payloads are ignored.

#### `study:activity` (Server → Other Clients)
- Broadcast via `socket.broadcast.emit` (so the sender does not receive their own toast) with:
  ```json
  {
    "text": "A student finished Biology Chapter 1 (85% accuracy)"
  }
  ```
- Frontend displays this in an upper-left toast (`#study-toast`) for 5 seconds across all authenticated pages (`index.html`, `collection.html`, `test.html`).

---

## Integration Testing Specification (Vitest + Supertest)

Write integration tests against the Express app (`createApp()`) and PostgreSQL database using **Vitest** and **Supertest**.

### Setup & Configuration

- **Packages**: `vitest`, `supertest`, `@types/supertest` (dev dependencies).
- **`package.json` scripts**:
  - `"test": "vitest run"`
  - `"test:watch": "vitest"`
- **`vitest.config.ts`**:
  - Set `test.environment` to `"node"`.
  - Set `test.fileParallelism` to `false` so test files share the database safely without race conditions.

### Required Test Cases

#### 1. Auth Login (`tests/auth.test.ts`)
- **Valid credentials (`POST /api/auth/login`)**:
  - Register a user, then log in with the same email and password.
  - Expect `200 OK`, response `user` matches `id` and `email`, `passwordHash` is omitted, and `Set-Cookie` includes `flashcards_token`.
- **Wrong password (`POST /api/auth/login`)**:
  - Expect `401 Unauthorized` with `{ "error": "Invalid email or password" }` and no `Set-Cookie` header.
- **Non-existent email (`POST /api/auth/login`)**:
  - Expect `401 Unauthorized` with `{ "error": "Invalid email or password" }`.
- **Invalid payload (`POST /api/auth/login`)**:
  - Send malformed email / empty password; expect `422 Unprocessable Entity` with `{ "error": "Invalid request body" }`.

#### 2. Collections Visibility (`tests/collections.test.ts`)
- **User sees only their own collections (`GET /api/collections`)**:
  - Create User A and User B, each creating their own collection.
  - Expect `GET /api/collections` as User A to return `200 OK` containing only User A's collection (with `userId` matching User A and `cardCount: 0`), and `GET /api/collections` as User B to return only User B's collection.

#### 3. Create Collection (`tests/collections.test.ts`)
- **Unauthenticated user (`POST /api/collections`)**:
  - Send request without auth cookie; expect `401 Unauthorized` with `{ "error": "Authentication required" }`.
- **Authenticated user (`POST /api/collections`)**:
  - Send `{ "title": "..." }` with auth cookie; expect `201 Created` with the created collection (`id`, `userId`, `title`, `cardCount: 0`).

#### 4. Delete Collection & Ownership (`tests/collections.test.ts`)
- **Cross-user deletion blocked (`DELETE /api/collections/:collectionId`)**:
  - Owner creates a collection; another user attempts to `DELETE` it.
  - Expect `404 Not Found` with `{ "error": "Collection not found" }`, and verify `GET /api/collections/:collectionId` as the owner still returns `200 OK`.
- **Owner deletes collection (`DELETE /api/collections/:collectionId`)**:
  - Owner sends `DELETE`; expect `200 OK` with `{ "ok": true }`.
  - Verify the collection is actually removed: `GET /api/collections/:collectionId` returns `404 Not Found` and `GET /api/collections` no longer includes it.
