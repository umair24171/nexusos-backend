const { body, validationResult, param, query } = require('express-validator');

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      error: 'Validation failed',
      code: 'VALIDATION_ERROR',
      details: errors.array()
    });
  }
  next();
};

const registerValidator = [
  body('name').trim().notEmpty().withMessage('Name is required'),
  body('email').isEmail().withMessage('Valid email is required'),
  body('password')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters'),
  validate
];

const loginValidator = [
  body('email').isEmail().withMessage('Valid email is required'),
  body('password').notEmpty().withMessage('Password is required'),
  validate
];

const createAgentValidator = [
  body('name').trim().notEmpty().withMessage('Agent name is required'),
  body('description').optional().trim(),
  body('permissions.allowedTools').optional().isArray(),
  body('permissions.blockedTools').optional().isArray(),
  body('permissions.maxActionsPerMinute').optional().isInt({ min: 1 }),
  body('permissions.maxTokensPerCall').optional().isInt({ min: 1 }),
  body('permissions.allowedDomains').optional().isArray(),
  validate
];

const updateAgentValidator = [
  body('name').optional().trim().notEmpty(),
  body('description').optional().trim(),
  body('permissions').optional().isObject(),
  validate
];

const createApiKeyValidator = [
  body('name').optional().trim(),
  validate
];

const refreshTokenValidator = [
  body('refreshToken').notEmpty().withMessage('Refresh token is required'),
  validate
];

const createAlertRuleValidator = [
  body('type').notEmpty().withMessage('Alert type is required'),
  body('severity').notEmpty().withMessage('Severity is required'),
  validate
];

const paginationValidator = [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  validate
];

module.exports = {
  validate,
  registerValidator,
  loginValidator,
  createAgentValidator,
  updateAgentValidator,
  createApiKeyValidator,
  refreshTokenValidator,
  createAlertRuleValidator,
  paginationValidator
};
