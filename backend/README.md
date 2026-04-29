# Smart Queue Backend

Node.js + Express backend for Universal Smart Queue Management with:

- PostgreSQL + Prisma persistence
- JWT authentication
- Multi-organization queue isolation
- FIFO normal queue + max-heap priority queue

## 1) Setup

1. Copy env file:

```bash
cp .env.example .env
```

2. Update `.env` with your PostgreSQL credentials.

3. Install dependencies:

```bash
npm install
```

4. Generate Prisma client:

```bash
npm run prisma:generate
```

5. Run migration:

```bash
npm run prisma:migrate -- --name init
```

6. Start server:

```bash
npm run dev
```

Server runs on `http://localhost:4000`.

## 2) Main API Groups

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/auth/me`
- `GET /api/orgs`
- `POST /api/orgs`
- `POST /api/orgs/:orgId/queue/join`
- `POST /api/orgs/:orgId/queue/serve-next`
- `GET /api/orgs/:orgId/queue/status`
- `GET /api/orgs/:orgId/tokens/:tokenId`
- `GET /api/orgs/:orgId/tokens/:tokenId/position`
- `PATCH /api/orgs/:orgId/tokens/:tokenId/complete`
- `GET /api/orgs/:orgId/history`
