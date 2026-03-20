const sendSuccess = (res, data = null, message = 'Success', pagination = null, statusCode = 200) => {
  const response = {
    success: true,
    data,
    message
  };

  if (pagination) {
    response.pagination = pagination;
  }

  res.status(statusCode).json(response);
};

const sendError = (res, error, statusCode = 400, code = 'ERROR') => {
  res.status(statusCode).json({
    success: false,
    error: typeof error === 'string' ? error : error.message,
    code
  });
};

module.exports = {
  sendSuccess,
  sendError
};
