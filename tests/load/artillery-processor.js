module.exports = {
  setAuthToken,
  generateRandomId,
  logResponse,
};

function setAuthToken(requestParams, context, ee, next) {
  requestParams.headers = requestParams.headers || {};
  requestParams.headers['Authorization'] = `Bearer ${process.env.TEST_TOKEN || 'test-token'}`;
  return next();
}

function generateRandomId(requestParams, context, ee, next) {
  context.vars.randomId = Math.floor(Math.random() * 100) + 1;
  return next();
}

function logResponse(requestParams, response, context, ee, next) {
  if (response.statusCode >= 400) {
    console.log(`Error response: ${response.statusCode} - ${response.body}`);
  }
  return next();
}
