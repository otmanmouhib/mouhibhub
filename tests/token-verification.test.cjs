const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const path = require('node:path');
const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');
const ts = require('typescript');

function loadTypeScript(file, dependencies = {}) {
  const filename = path.resolve(__dirname, '..', file);
  const source = fs.readFileSync(filename, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText;
  const module = { exports: {} };
  const localRequire = createRequire(filename);
  const requireDependency = (name) =>
    Object.hasOwn(dependencies, name) ? dependencies[name] : localRequire(name);
  const execute = vm.runInThisContext(`(function (exports, require, module) { ${compiled}\n})`, { filename });
  execute(module.exports, requireDependency, module);
  return module.exports;
}

const email = loadTypeScript('lib/email.ts');

test('stored hashes verify raw tokens, respect expiry, and consume only when requested', async () => {
  const records = [];
  const collection = {
    createIndex: async () => {},
    insertOne: async (record) => {
      record._id = String(records.length + 1);
      records.push(record);
      return { insertedId: record._id };
    },
    find: (query) => ({
      toArray: async () => records.filter((record) =>
        record.type === query.type &&
        record.email === query.email &&
        record.userId === query.userId &&
        record.expiresAt > query.expiresAt.$gt),
    }),
    deleteOne: async ({ _id }) => {
      const index = records.findIndex((record) => record._id === _id);
      if (index >= 0) records.splice(index, 1);
    },
  };
  const tokens = loadTypeScript('lib/tokens.ts', {
    './mongodb': { getDb: async () => ({ collection: () => collection }) },
    './email': email,
  });

  const code = 'ABC123XYZ789';
  const address = 'user@example.test';
  await tokens.storeToken(await email.hashToken(code), 'registration', null, address, new Date(Date.now() + 60000));
  assert.equal(await tokens.verifyToken('WRONGCODE', 'registration', null, address, false), false);
  assert.equal(await tokens.verifyToken(code, 'registration', null, address, false), true);
  assert.equal(await tokens.verifyToken(code, 'registration', null, address), true);
  assert.equal(await tokens.verifyToken(code, 'registration', null, address), false);

  await tokens.storeToken(await email.hashToken(code), 'registration', null, address, new Date(Date.now() - 1000));
  assert.equal(await tokens.verifyToken(code, 'registration', null, address), false);
});

test('registration and email-link routes pass raw tokens to the verifier', async () => {
  const rawToken = 'ABC123XYZ789';
  const userId = '0123456789abcdef01234567';
  const address = 'user@example.test';
  const calls = [];
  const tokenFunctions = {
    verifyToken: async (...args) => { calls.push(args); return true; },
    revokeUserTokens: async () => {},
  };
  const db = {
    collection: (name) => name === 'verificationTokens'
      ? { findOne: async () => ({ userId, email: address }) }
      : { insertOne: async () => ({}), updateOne: async () => ({ matchedCount: 1 }) },
  };
  const rateLimit = { checkRateLimit: async () => ({ allowed: true }) };
  const request = (body) => ({
    headers: new Headers(),
    json: async () => body,
  });
  const registration = loadTypeScript('app/api/auth/register/verify-code/route.ts', {
    '../../../../../lib/tokens': tokenFunctions,
    '../../../../../lib/rate-limit': rateLimit,
  });
  assert.equal((await registration.POST(request({ email: address, code: rawToken }))).status, 200);
  assert.deepEqual(calls.pop(), [rawToken, 'registration', null, address, false]);

  const createAccount = loadTypeScript('app/api/auth/register/verify/route.ts', {
    '../../../../../lib/tokens': tokenFunctions,
    '../../../../../lib/mongodb': { getDb: async () => db },
    bcryptjs: { hash: async () => 'password-hash' },
  });
  assert.equal((await createAccount.POST(request({ email: address, code: rawToken, password: 'password123' }))).status, 201);
  assert.deepEqual(calls.pop(), [rawToken, 'registration', null, address]);

  for (const [file, type] of [
    ['app/api/auth/reset-password/route.ts', 'password-reset'],
    ['app/api/auth/verify-email/route.ts', 'email-verification'],
  ]) {
    const route = loadTypeScript(file, {
      '../../../../lib/tokens': tokenFunctions,
      '../../../../lib/mongodb': { getDb: async () => db },
      '../../../../lib/email': email,
      '../../../../lib/auth': { revokeAuthToken: async () => {} },
      bcryptjs: { hash: async () => 'password-hash' },
    });
    assert.equal((await route.POST(request({ token: rawToken, password: 'password123' }))).status, 200);
    assert.deepEqual(calls.pop(), [rawToken, type, userId, address]);
  }
});
