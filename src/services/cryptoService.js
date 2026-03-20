const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const generateRandomBytes = (length = 32) => {
  return crypto.randomBytes(length).toString('hex');
};

const hashSHA256 = (data) => {
  return crypto.createHash('sha256').update(data).digest('hex');
};

const hashPassword = async (password) => {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(password, salt);
};

const comparePassword = async (password, hash) => {
  return bcrypt.compare(password, hash);
};

const generateApiKey = () => {
  const keyType = Math.random() > 0.5 ? 'live' : 'test';
  const randomPart = crypto.randomBytes(32).toString('hex');
  const prefix = keyType === 'live' ? 'nxs_live_' : 'nxs_test_';
  return {
    key: `${prefix}${randomPart}`,
    prefix: prefix.slice(0, -1),
    hash: hashSHA256(`${prefix}${randomPart}`)
  };
};

const generateAgentId = () => {
  return `nexus_agt_${crypto.randomBytes(12).toString('hex')}`;
};

const generateAgentSecret = () => {
  return crypto.randomBytes(32).toString('hex');
};

const generateHash = (data) => {
  return crypto.createHash('sha256').update(JSON.stringify(data)).digest('hex');
};

const generateLogHash = (data, sequenceNumber, previousLogHash) => {
  const combined = {
    ...data,
    sequenceNumber,
    previousLogHash
  };
  return hashSHA256(JSON.stringify(combined));
};

module.exports = {
  generateRandomBytes,
  hashSHA256,
  hashPassword,
  comparePassword,
  generateApiKey,
  generateAgentId,
  generateAgentSecret,
  generateHash,
  generateLogHash
};
