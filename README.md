# GTDC Server

RESTful API server for a Getting Things Done (GTD) productivity system. Manages an inbox for capturing thoughts, projects, next actions, and contexts/locations.

## Tech Stack

- **Runtime:** Node.js 22
- **Framework:** Express
- **Database:** PostgreSQL 16
- **Auth:** JWT + bcrypt
- **Query Builder:** Knex.js

## Getting Started

### Prerequisites

- Node.js 22+
- PostgreSQL 16+

### Setup

```bash
# Install dependencies
npm install

# Copy environment config and edit as needed
cp .env.example .env

# Create the database
sudo -u postgres createdb gtdc

# Run migrations
npm run migrate

# Start dev server (with auto-reload)
npm run dev
```

The server starts on `http://localhost:3000` by default.

## API Endpoints

All endpoints return JSON. Protected routes require an `Authorization: Bearer <token>` header.

### Auth (public)

| Method | Endpoint              | Description      |
|--------|-----------------------|------------------|
| POST   | `/api/auth/register`  | Create account   |
| POST   | `/api/auth/login`     | Login, get JWT   |

### Inbox (protected)

| Method | Endpoint          | Description                     |
|--------|-------------------|---------------------------------|
| GET    | `/api/inbox`      | List unprocessed items          |
| POST   | `/api/inbox`      | Capture a new thought           |
| PATCH  | `/api/inbox/:id`  | Update / mark as processed      |
| DELETE | `/api/inbox/:id`  | Delete an inbox item            |

### Projects (protected)

| Method | Endpoint              | Description                          |
|--------|-----------------------|--------------------------------------|
| GET    | `/api/projects`       | List projects (filter: `?status=`)   |
| GET    | `/api/projects/:id`   | Get project with its actions         |
| POST   | `/api/projects`       | Create a project                     |
| PATCH  | `/api/projects/:id`   | Update a project                     |
| DELETE | `/api/projects/:id`   | Delete a project                     |

### Actions (protected)

| Method | Endpoint             | Description                                          |
|--------|----------------------|------------------------------------------------------|
| GET    | `/api/actions`       | List actions (filter: `?status=`, `?project_id=`, `?context_id=`) |
| GET    | `/api/actions/:id`   | Get a single action with contexts                    |
| POST   | `/api/actions`       | Create an action (accepts `contextIds` array)        |
| PATCH  | `/api/actions/:id`   | Update an action                                     |
| DELETE | `/api/actions/:id`   | Delete an action                                     |

### Contexts (protected)

| Method | Endpoint              | Description          |
|--------|-----------------------|----------------------|
| GET    | `/api/contexts`       | List all contexts    |
| POST   | `/api/contexts`       | Create a context     |
| PATCH  | `/api/contexts/:id`   | Update a context     |
| DELETE | `/api/contexts/:id`   | Delete a context     |

### Health

| Method | Endpoint       | Description   |
|--------|----------------|---------------|
| GET    | `/api/health`  | Health check  |

## Project Structure

```
src/
├── config/         # Environment & app config
├── db/
│   ├── knex.js     # Database connection
│   └── migrations/ # Schema migrations
├── middleware/
│   ├── auth.js     # JWT authentication
│   └── errorHandler.js
├── routes/
│   ├── auth.js     # Register & login
│   ├── inbox.js    # Inbox capture & processing
│   ├── projects.js # Project management
│   ├── actions.js  # Next actions with context support
│   └── contexts.js # Locations / contexts
├── utils/
│   └── errors.js   # Custom error classes
└── index.js        # App entry point
```

## License

MIT
