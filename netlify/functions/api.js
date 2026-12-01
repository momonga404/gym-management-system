const serverless = require('serverless-http');
const { server } = require('../../server.js');

const app = serverless(server);

exports.handler = async (event, context) => {
  const functionPrefix = '/.netlify/functions/api';
  const requestPath = event.path || '/';
  const apiPath = requestPath.startsWith(functionPrefix)
    ? `/api${requestPath.slice(functionPrefix.length) || '/'}`
    : requestPath;

  return app({ ...event, path: apiPath, rawPath: apiPath }, context);
};