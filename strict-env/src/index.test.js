import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  validateEnv,
  EnvError,
  str,
  num,
  bool,
  port,
  url,
  email,
  oneOf,
  json,
} from './index.js';

test('validates a happy-path environment with coercion', () => {
  const env = validateEnv(
    {
      NODE_ENV: oneOf(['development', 'production', 'test']),
      PORT: port(),
      DEBUG: bool(),
      MAX_CONN: num({ int: true }),
    },
    { NODE_ENV: 'production', PORT: '8080', DEBUG: 'yes', MAX_CONN: '50' },
  );

  assert.equal(env.NODE_ENV, 'production');
  assert.equal(env.PORT, 8080);
  assert.equal(env.DEBUG, true);
  assert.equal(env.MAX_CONN, 50);
});

test('returned object is frozen', () => {
  const env = validateEnv({ FOO: str() }, { FOO: 'bar' });
  assert.throws(() => {
    'use strict';
    env.FOO = 'changed';
  });
});

test('applies defaults when a variable is missing', () => {
  const env = validateEnv(
    { PORT: port({ default: 3000 }), ENABLE: bool({ default: false }) },
    {},
  );
  assert.equal(env.PORT, 3000);
  assert.equal(env.ENABLE, false);
});

test('optional variables resolve to undefined', () => {
  const env = validateEnv({ SENTRY_DSN: url({ optional: true }) }, {});
  assert.equal(env.SENTRY_DSN, undefined);
});

test('throws EnvError listing every problem at once', () => {
  try {
    validateEnv(
      {
        PORT: port(),
        API_KEY: str({ min: 16 }),
        NODE_ENV: oneOf(['development', 'production']),
      },
      { PORT: 'abc', API_KEY: 'short', NODE_ENV: 'staging' },
    );
    assert.fail('expected EnvError to be thrown');
  } catch (err) {
    assert.ok(err instanceof EnvError);
    assert.equal(err.errors.length, 3);
    assert.match(err.message, /3 errors/);
  }
});

test('reports a required variable that is not set', () => {
  assert.throws(
    () => validateEnv({ SECRET: str() }, {}),
    /"SECRET" is required but was not set/,
  );
});

test('num enforces bounds and integer option', () => {
  assert.throws(() => validateEnv({ N: num({ min: 10 }) }, { N: '5' }), />= 10/);
  assert.throws(() => validateEnv({ N: num({ int: true }) }, { N: '1.5' }), /integer/);
  const env = validateEnv({ N: num({ min: 0, max: 100 }) }, { N: '42' });
  assert.equal(env.N, 42);
});

test('bool accepts a range of truthy/falsy spellings', () => {
  for (const raw of ['true', '1', 'YES', 'on']) {
    assert.equal(validateEnv({ B: bool() }, { B: raw }).B, true);
  }
  for (const raw of ['false', '0', 'No', 'off']) {
    assert.equal(validateEnv({ B: bool() }, { B: raw }).B, false);
  }
  assert.throws(() => validateEnv({ B: bool() }, { B: 'maybe' }), /must be a boolean/);
});

test('port rejects out-of-range values', () => {
  assert.throws(() => validateEnv({ P: port() }, { P: '70000' }), /valid port/);
  assert.throws(() => validateEnv({ P: port() }, { P: '0' }), /valid port/);
});

test('url validates and can restrict protocols', () => {
  assert.throws(() => validateEnv({ U: url() }, { U: 'not a url' }), /valid URL/);
  assert.throws(
    () => validateEnv({ U: url({ protocols: ['https'] }) }, { U: 'http://x.com' }),
    /protocols: https/,
  );
  const env = validateEnv({ U: url({ protocols: ['https'] }) }, { U: 'https://x.com' });
  assert.equal(env.U, 'https://x.com');
});

test('email validates format', () => {
  assert.throws(() => validateEnv({ E: email() }, { E: 'nope' }), /valid email/);
  assert.equal(validateEnv({ E: email() }, { E: 'a@b.co' }).E, 'a@b.co');
});

test('str supports empty, trim, and regex rules', () => {
  assert.throws(() => validateEnv({ S: str() }, { S: '' }), /must not be empty/);
  assert.equal(validateEnv({ S: str({ allowEmpty: true }) }, { S: '' }).S, '');
  assert.equal(validateEnv({ S: str({ trim: true }) }, { S: '  hi  ' }).S, 'hi');
  assert.throws(
    () => validateEnv({ S: str({ regex: /^v\d+$/ }) }, { S: 'x1' }),
    /required pattern/,
  );
});

test('json parses structured values', () => {
  const env = validateEnv({ J: json() }, { J: '{"a":1,"b":[2,3]}' });
  assert.deepEqual(env.J, { a: 1, b: [2, 3] });
  assert.throws(() => validateEnv({ J: json() }, { J: '{bad}' }), /valid JSON/);
});

test('oneOf requires a non-empty choice list', () => {
  assert.throws(() => oneOf([]), /non-empty array/);
});

test('rejects a malformed schema entry', () => {
  assert.throws(
    () => validateEnv({ X: 'not-a-validator' }, { X: '1' }),
    /invalid schema/,
  );
});
