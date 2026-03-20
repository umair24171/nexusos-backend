# NexusOS Backend

Production-ready backend for the NexusOS AI Agent Monitoring and Management Platform.

## Features

- **Agent Management**: Register, monitor, and control multiple AI agents
- **Audit Logging**: Immutable, blockchain-style audit logs with hash chain verification
- **Anomaly Detection**: Real-time detection of rate violations, blocked domains, and unusual patterns
- **Alert System**: Configurable alerts for security and operational issues
- **API Keys**: Secure API key management with SHA256 hashing
- **WebSocket Support**: Real-time updates via Socket.IO
- **Billing Integration**: LemonSqueezy payment processing
- **Rate Limiting**: Built-in rate limiting on all endpoints
- **JWT Authentication**: Secure token-based auth with refresh tokens

## Architecture

```
src/
├── config/          # Configuration and environment setup
├── models/          # MongoDB schemas
├── routes/          # API endpoints
├── middleware/      # Authentication, validation, error handling
├── services/        # Business logic layer
└── utils/          # Helper functions
```

## Installation

### Prerequisites
- Node.js 18+
- MongoDB (Atlas or local)
- npm or yarn

### Setup

1. Install dependencies:
```bash
npm install
```

2. Create `.env` file from `.env.example`:
```bash
cp .env.example .env
```

3. Configure environment variables:
```env
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=generate_32_random_bytes
JWT_REFRESH_SECRET=generate_another_32_random_bytes
PORT=3001
```

4. Start the server:
```bash
npm start
```

For development with auto-reload:
```bash
npm run dev
```

## API Endpoints

### Authentication (`/api/v1/auth`)
- `POST /register` - Register new user
- `POST /login` - Login user
- `POST /refresh` - Refresh access token
- `POST /logout` - Logout user
- `GET /me` - Get current user profile

### Agents (`/api/v1/agents`)
- `GET /` - List user's agents
- `POST /` - Create new agent (returns agentSecret once)
- `GET /:agentId` - Get agent details
- `PATCH /:agentId` - Update agent
- `DELETE /:agentId` - Delete agent
- `POST /:agentId/kill` - Kill agent (blocks ingestion)
- `POST /:agentId/pause` - Pause agent
- `POST /:agentId/resume` - Resume agent
- `GET /:agentId/logs` - Get agent logs (paginated)
- `GET /:agentId/stats` - Get agent statistics

### Logs (`/api/v1/logs`)
- `POST /ingest` - Ingest logs from agents (API key auth)
- `GET /` - Get all logs (JWT auth, paginated)
- `GET /export` - Export logs as CSV or JSON

### API Keys (`/api/v1/keys`)
- `GET /` - List API keys
- `POST /` - Create new API key (returned once)
- `DELETE /:keyId` - Revoke API key

### Alerts (`/api/v1/alerts`)
- `GET /` - List alerts
- `PATCH /:alertId/resolve` - Mark alert as resolved
- `GET /rules` - Get alert rules
- `PUT /rules` - Update alert rules

### Billing (`/api/v1/billing`)
- `GET /plans` - List all plans
- `GET /subscription` - Get current subscription
- `POST /checkout` - Create checkout session
- `POST /portal` - Get customer portal URL
- `POST /webhook` - LemonSqueezy webhook handler
- `GET /usage` - Get current month's usage

### Webhooks (`/api/v1/webhooks`)
- `POST /lemonsqueezy` - LemonSqueezy webhook handler

## Authentication

### JWT Authentication
Bearer token in `Authorization` header:
```
Authorization: Bearer <access_token>
```

### API Key Authentication
Used for agent log ingestion:
```
Authorization: Bearer <api_key>
X-Agent-ID: <agent_id>
```

## Security

### API Keys
- Format: `nxs_live_<32_random_bytes>` or `nxs_test_<32_random_bytes>`
- Stored as SHA256 hashes only
- Shown only once during creation

### Agent Secrets
- Bcrypt hashed
- Shown only once during agent creation
- Used for generating API keys

### Audit Logs
- **Immutable**: Cannot be updated or deleted
- **Hash Chain**: Each log includes hash of previous log
- **Sequential Numbering**: Monotonically increasing per agent
- **Verification**: Hash = SHA256(data + sequenceNumber + previousLogHash)

### Kill Switch
- Agents with `status: killed` are blocked from log ingestion
- Returns 403 Forbidden on ingest attempts
- Prevents any further activity

## Anomaly Detection

Real-time checks on every log ingest:

1. **Rate Exceeded**: Actions in 1 minute > maxActionsPerMinute
2. **Unknown Tool**: Tool not in allowedTools (if defined)
3. **Blocked Tool**: Tool in blockedTools
4. **Blocked Domain**: HTTP requests to domains not in allowedDomains
5. **Token Limit**: Token usage exceeds maxTokensPerCall
6. **Agent Down**: No activity for 10+ minutes (checked every 5 min)

## Plan Limits

```javascript
free:       { maxAgents: 3,        logRetentionDays: 7,   logsPerMonth: 10000 }
starter:    { maxAgents: 10,       logRetentionDays: 30,  logsPerMonth: 100000 }
pro:        { maxAgents: 50,       logRetentionDays: 90,  logsPerMonth: 1000000 }
enterprise: { maxAgents: Infinity, logRetentionDays: 365, logsPerMonth: Infinity }
```

## WebSocket Events

Connect to WebSocket after authentication:

### Emitted Events
- `new_log` - New log from agent
- `new_alert` - New alert created
- `agent_status` - Agent status changed (active/paused/killed)

### Listen Events
- `authenticate` - Authenticate with userId
- `join_agent` - Join agent-specific room
- `leave_agent` - Leave agent room

## Pagination

All list endpoints support pagination:
```
?page=1&limit=20
```

Response includes pagination metadata:
```json
{
  "success": true,
  "data": [],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 100,
    "totalPages": 5,
    "hasNextPage": true,
    "hasPrevPage": false
  }
}
```

## Response Format

All endpoints return consistent format:

### Success
```json
{
  "success": true,
  "data": {},
  "message": "Operation successful",
  "pagination": {}
}
```

### Error
```json
{
  "success": false,
  "error": "Error message",
  "code": "ERROR_CODE"
}
```

## Deployment

### Docker
```bash
docker build -t nexusos-backend .
docker run -p 3001:3001 --env-file .env nexusos-backend
```

### Railway
Push to GitHub and Railway will automatically deploy using `railway.toml`.

### Environment Variables
All required variables are in `.env.example`. Set them in your deployment platform.

## Development

### Project Structure
- **config/**: Environment and database configuration
- **models/**: MongoDB schemas using Mongoose
- **routes/**: Express route handlers
- **middleware/**: Authentication, validation, error handling
- **services/**: Reusable business logic
- **utils/**: Helper functions (logger, pagination, response)

### Key Services

**cryptoService.js**: Cryptographic operations
- API key generation
- Password hashing/comparison
- Hash generation for logs

**anomalyService.js**: Anomaly detection
- Real-time checks on log ingestion
- Agent down detection
- Alert creation

**alertService.js**: Alert management
- Alert retrieval and filtering
- Alert resolution
- Old alert cleanup

**lemonsqueezyService.js**: Billing integration
- Checkout session creation
- Customer portal access
- Webhook verification and handling

**wsService.js**: WebSocket management
- Socket.IO initialization
- Event emissions
- Room management

## Error Codes

Common error codes returned by the API:

- `UNAUTHORIZED` - Missing or invalid authentication
- `FORBIDDEN` - User lacks permission
- `NOT_FOUND` - Resource not found
- `INVALID_CREDENTIALS` - Login failed
- `DUPLICATE_ENTRY` - Email or key already exists
- `AGENT_LIMIT_REACHED` - User exceeded agent quota
- `IMMUTABLE_LOG` - Cannot update audit logs
- `INVALID_PLAN` - Invalid or free plan
- `SERVICE_UNAVAILABLE` - Billing service not configured

## Monitoring

The backend includes comprehensive logging:

```javascript
logger.info(message, metadata)   // Info level
logger.warn(message, metadata)   // Warning level
logger.error(message, metadata)  // Error level
logger.debug(message, metadata)  // Debug (dev only)
```

All logs output as JSON for easy parsing and aggregation.

## Performance

- Rate limiting prevents abuse
- Pagination handles large datasets
- Indexes on frequently queried fields
- Immutable log design prevents N+1 queries
- In-memory refresh token store for fast revocation

## License

MIT
