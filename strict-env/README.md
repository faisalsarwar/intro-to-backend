# strict-env

> Validate and type your environment variables at startup — zero dependencies, fail fast, readable errors.

[![CI](https://github.com/faisalsarwar/intro-to-backend/actions/workflows/strict-env-ci.yml/badge.svg)](https://github.com/faisalsarwar/intro-to-backend/actions/workflows/strict-env-ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)
[![Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](#why)

Your app should refuse to boot with a bad configuration — not crash three
requests later because `process.env.PORT` was the string `"abc"` or a required
`DATABASE_URL` was never set. **strict-env** checks the whole environment once,
at startup, and gives you a single readable report of everything that's wrong.

```
Environment validation failed (3 errors):
  ✗ "PORT" must be a valid port (1-65535), got "abc"
  ✗ "API_KEY" must be at least 16 characters long
  ✗ "NODE_ENV" must be one of [development, production], got "staging"
```

## Why

- **Zero dependencies.** One small file. Nothing to audit, nothing to update.
- **Fail fast.** Catch misconfiguration at boot, not in production.
- **All errors at once.** Fix your `.env` in one pass instead of whack-a-mole.
- **Coerced & typed.** `PORT` comes back as a `number`, `DEBUG` as a `boolean`.
- **Frozen result.** The returned config object can't be mutated by accident.
- **Modern.** Pure ESM, built on the standard library (`URL`, `JSON`), Node 18+.

## Install

```bash
npm install strict-env
```

> Already using [`dotenv`](https://www.npmjs.com/package/dotenv)? Load it first,
> then validate — strict-env reads from `process.env` by default.

## Usage

```js
import 'dotenv/config'; // optional: load a .env file first
import { validateEnv, str, num, bool, port, url, email, oneOf, json } from 'strict-env';

export const env = validateEnv({
  NODE_ENV:     oneOf(['development', 'production', 'test'], { default: 'development' }),
  PORT:         port({ default: 3000 }),
  DATABASE_URL: url({ protocols: ['postgres', 'mysql', 'mongodb'] }),
  API_KEY:      str({ min: 16 }),
  ADMIN_EMAIL:  email(),
  ENABLE_CACHE: bool({ default: false }),
  MAX_UPLOAD:   num({ int: true, min: 1, max: 100, default: 25 }),
  SENTRY_DSN:   url({ optional: true }),
});

// env.PORT is a number, env.ENABLE_CACHE is a boolean, and the object is frozen.
console.log(`Starting on port ${env.PORT} in ${env.NODE_ENV} mode`);
```

If anything is invalid, `validateEnv` throws an `EnvError` with the full list on
`error.errors`. Put it at the very top of your entry file so a bad config stops
the process before any server starts listening.

## Validators

| Validator | Returns | Options |
|-----------|---------|---------|
| `str(opts)` | `string` | `min`, `max`, `regex`, `trim`, `allowEmpty`, `default`, `optional` |
| `num(opts)` | `number` | `min`, `max`, `int`, `default`, `optional` |
| `bool(opts)` | `boolean` | `default`, `optional` — accepts `true/1/yes/y/on` & `false/0/no/n/off` |
| `port(opts)` | `number` | `default`, `optional` — integer 1–65535 |
| `url(opts)` | `string` | `protocols` (e.g. `['https']`), `default`, `optional` |
| `email(opts)` | `string` | `default`, `optional` |
| `oneOf(choices, opts)` | `string` | `default`, `optional` |
| `json(opts)` | parsed value | `default`, `optional` |

Common options on every validator:

- **`default`** — value used when the variable is absent (makes it optional).
- **`optional: true`** — allow it to be missing, resolving to `undefined`.

## Custom source

By default strict-env reads `process.env`. Pass any object as the second
argument — handy for tests:

```js
const env = validateEnv({ PORT: port() }, { PORT: '8080' });
```

## Handling the error yourself

```js
import { validateEnv, EnvError, str } from 'strict-env';

try {
  const env = validateEnv({ SECRET: str({ min: 32 }) });
} catch (err) {
  if (err instanceof EnvError) {
    console.error(err.message);     // full human-readable report
    console.error(err.errors);      // string[] of individual problems
    process.exit(1);
  }
  throw err;
}
```

## Design notes

- Validation runs once; the result is a plain frozen object with no getters or
  proxies, so hot paths pay nothing.
- `url` uses the WHATWG `URL` parser and `json` uses `JSON.parse` — no regex
  guesswork, no bundled parsers.
- Every error names the offending variable and what it expected, so the message
  is actionable without reading the source.

## License

[MIT](./LICENSE) © Faisal Sarwar Al Balushi
