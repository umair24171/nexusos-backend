const express = require('express');
const ApiKey = require('../models/ApiKey');
const authMiddleware = require('../middleware/auth');
const { sendSuccess, sendError } = require('../utils/response');
const { getPaginationParams, getPaginationMeta } = require('../utils/pagination');
const cryptoService = require('../services/cryptoService');
const { createApiKeyValidator, paginationValidator } = require('../middleware/validator');
const logger = require('../utils/logger');

const router = express.Router();

router.get('/', authMiddleware, paginationValidator, async (req, res, next) => {
  try {
    const { page, limit, skip } = getPaginationParams(req.query);

    const apiKeys = await ApiKey.find({ userId: req.userId })
      .select('-keyHash')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    const total = await ApiKey.countDocuments({ userId: req.userId });

    sendSuccess(res, apiKeys, 'API keys retrieved', getPaginationMeta(page, limit, total));
  } catch (error) {
    next(error);
  }
});

router.post('/', authMiddleware, createApiKeyValidator, async (req, res, next) => {
  try {
    const { name } = req.body;

    const { key, prefix, hash } = cryptoService.generateApiKey();

    const apiKey = new ApiKey({
      userId: req.userId,
      name: name || `Key ${new Date().toISOString()}`,
      keyHash: hash,
      keyPrefix: prefix
    });

    await apiKey.save();

    logger.info('API key created', {
      userId: req.userId,
      keyId: apiKey._id,
      prefix
    });

    sendSuccess(
      res,
      {
        id: apiKey._id,
        name: apiKey.name,
        keyPrefix: apiKey.keyPrefix,
        createdAt: apiKey.createdAt,
        key
      },
      'API key created successfully. Save this key — it will not be shown again.',
      null,
      201
    );
  } catch (error) {
    if (error.code === 11000) {
      return sendError(res, 'Key already exists', 409, 'DUPLICATE_KEY');
    }
    next(error);
  }
});

router.delete('/:keyId', authMiddleware, async (req, res, next) => {
  try {
    const apiKey = await ApiKey.findOneAndDelete({
      _id: req.params.keyId,
      userId: req.userId
    });

    if (!apiKey) {
      return sendError(res, 'API key not found', 404, 'NOT_FOUND');
    }

    logger.info('API key revoked', {
      userId: req.userId,
      keyId: req.params.keyId,
      prefix: apiKey.keyPrefix
    });

    sendSuccess(res, null, 'API key revoked');
  } catch (error) {
    next(error);
  }
});

module.exports = router;
