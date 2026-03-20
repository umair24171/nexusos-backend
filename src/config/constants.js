module.exports = {
  PLANS: {
    free: {
      maxAgents: 3,
      logRetentionDays: 7,
      logsPerMonth: 10000,
      alertsEnabled: false,
      webhooksEnabled: false,
      price: 0
    },
    starter: {
      maxAgents: 10,
      logRetentionDays: 30,
      logsPerMonth: 100000,
      alertsEnabled: true,
      webhooksEnabled: false,
      price: 29
    },
    pro: {
      maxAgents: 50,
      logRetentionDays: 90,
      logsPerMonth: 1000000,
      alertsEnabled: true,
      webhooksEnabled: true,
      price: 99
    },
    enterprise: {
      maxAgents: Infinity,
      logRetentionDays: 365,
      logsPerMonth: Infinity,
      alertsEnabled: true,
      webhooksEnabled: true,
      price: 499
    }
  },

  API_KEY_PREFIX: {
    LIVE: 'nxs_live_',
    TEST: 'nxs_test_'
  },

  AGENT_ID_PREFIX: 'nexus_agt_',

  LOG_EVENTS: [
    'agent.registered',
    'agent.action',
    'agent.llm_call',
    'agent.http_request',
    'agent.killed',
    'agent.paused',
    'agent.resumed',
    'agent.anomaly',
    'agent.heartbeat'
  ],

  ALERT_TYPES: [
    'rate_exceeded',
    'unknown_tool',
    'blocked_domain',
    'anomaly_detected',
    'agent_down',
    'token_limit'
  ],

  ALERT_SEVERITY: ['info', 'warning', 'critical'],

  AGENT_STATUS: ['active', 'paused', 'killed'],

  USER_PLANS: ['free', 'starter', 'pro', 'enterprise'],

  RATE_LIMIT_WINDOW_MS: 60000, // 1 minute
  AGENT_DOWN_THRESHOLD_MS: 600000, // 10 minutes
  AGENT_DOWN_CHECK_INTERVAL_MS: 300000, // 5 minutes

  HTTP_STATUS_CODES: {
    OK: 200,
    CREATED: 201,
    BAD_REQUEST: 400,
    UNAUTHORIZED: 401,
    FORBIDDEN: 403,
    NOT_FOUND: 404,
    CONFLICT: 409,
    RATE_LIMITED: 429,
    INTERNAL_SERVER_ERROR: 500
  },

  LOG_RETENTION_CHECK_INTERVAL_MS: 86400000 // 1 day
};
