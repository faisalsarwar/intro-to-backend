/**
 * strict-env — Validate and type your environment variables at startup.
 *
 * Zero dependencies. Fail fast with a single, readable report of everything
 * that is wrong, instead of crashing deep inside your app at 3am because
 * `process.env.PORT` was the string "abc".
 *
 * @author Faisal Sarwar Al Balushi
 * @license MIT
 */

/**
 * Error thrown when one or more environment variables fail validation.
 * Carries the full list of individual problems on `.errors`.
 */
export class EnvError extends Error {
  /**
   * @param {string} message
   * @param {string[]} errors
   */
  constructor(message, errors = []) {
    super(message);
    this.name = 'EnvError';
    /** @type {string[]} */
    this.errors = errors;
  }
}

/**
 * @typedef {Object} Validator
 * @property {true} __strictEnv  Marker so validateEnv can recognise a spec.
 * @property {string} type       Human-readable type name, used in errors.
 * @property {(raw: string, name: string) => any} parse
 * @property {Record<string, any>} opts
 */

/**
 * @param {string} type
 * @param {(raw: string, name: string) => any} parse
 * @param {Record<string, any>} opts
 * @returns {Validator}
 */
function define(type, parse, opts) {
  return { __strictEnv: true, type, parse, opts: opts || {} };
}

const TRUTHY = new Set(['true', '1', 'yes', 'y', 'on']);
const FALSY = new Set(['false', '0', 'no', 'n', 'off']);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * A string value.
 * @param {{ default?: string, optional?: boolean, min?: number, max?: number,
 *           regex?: RegExp, trim?: boolean, allowEmpty?: boolean }} [opts]
 */
export function str(opts = {}) {
  return define('string', (raw, name) => {
    let v = opts.trim ? raw.trim() : raw;
    if (!opts.allowEmpty && v === '') {
      throw new Error(`"${name}" must not be empty`);
    }
    if (opts.min != null && v.length < opts.min) {
      throw new Error(`"${name}" must be at least ${opts.min} characters long`);
    }
    if (opts.max != null && v.length > opts.max) {
      throw new Error(`"${name}" must be at most ${opts.max} characters long`);
    }
    if (opts.regex && !opts.regex.test(v)) {
      throw new Error(`"${name}" does not match the required pattern ${opts.regex}`);
    }
    return v;
  }, opts);
}

/**
 * A numeric value. Coerces the string to a Number.
 * @param {{ default?: number, optional?: boolean, min?: number, max?: number,
 *           int?: boolean }} [opts]
 */
export function num(opts = {}) {
  return define('number', (raw, name) => {
    if (raw.trim() === '') {
      throw new Error(`"${name}" must be a number, but was empty`);
    }
    const v = Number(raw);
    if (Number.isNaN(v)) {
      throw new Error(`"${name}" must be a number (got "${raw}")`);
    }
    if (opts.int && !Number.isInteger(v)) {
      throw new Error(`"${name}" must be an integer (got "${raw}")`);
    }
    if (opts.min != null && v < opts.min) {
      throw new Error(`"${name}" must be >= ${opts.min} (got ${v})`);
    }
    if (opts.max != null && v > opts.max) {
      throw new Error(`"${name}" must be <= ${opts.max} (got ${v})`);
    }
    return v;
  }, opts);
}

/**
 * A boolean. Accepts true/1/yes/y/on and false/0/no/n/off (case-insensitive).
 * @param {{ default?: boolean, optional?: boolean }} [opts]
 */
export function bool(opts = {}) {
  return define('boolean', (raw, name) => {
    const v = raw.trim().toLowerCase();
    if (TRUTHY.has(v)) return true;
    if (FALSY.has(v)) return false;
    throw new Error(
      `"${name}" must be a boolean (true/false/1/0/yes/no/on/off), got "${raw}"`,
    );
  }, opts);
}

/**
 * A TCP port number (integer in the range 1–65535).
 * @param {{ default?: number, optional?: boolean }} [opts]
 */
export function port(opts = {}) {
  return define('port', (raw, name) => {
    const v = Number(raw);
    if (!Number.isInteger(v) || v < 1 || v > 65535) {
      throw new Error(`"${name}" must be a valid port (1-65535), got "${raw}"`);
    }
    return v;
  }, opts);
}

/**
 * A URL. Validated with the WHATWG URL parser.
 * @param {{ default?: string, optional?: boolean, protocols?: string[] }} [opts]
 */
export function url(opts = {}) {
  return define('url', (raw, name) => {
    let parsed;
    try {
      parsed = new URL(raw);
    } catch {
      throw new Error(`"${name}" must be a valid URL, got "${raw}"`);
    }
    if (opts.protocols) {
      const proto = parsed.protocol.replace(/:$/, '');
      if (!opts.protocols.includes(proto)) {
        throw new Error(
          `"${name}" must use one of these protocols: ${opts.protocols.join(', ')} (got "${proto}")`,
        );
      }
    }
    return raw;
  }, opts);
}

/**
 * An email address (simple, pragmatic validation).
 * @param {{ default?: string, optional?: boolean }} [opts]
 */
export function email(opts = {}) {
  return define('email', (raw, name) => {
    if (!EMAIL_RE.test(raw)) {
      throw new Error(`"${name}" must be a valid email address, got "${raw}"`);
    }
    return raw;
  }, opts);
}

/**
 * One of a fixed set of allowed string values.
 * @param {string[]} choices
 * @param {{ default?: string, optional?: boolean }} [opts]
 */
export function oneOf(choices, opts = {}) {
  if (!Array.isArray(choices) || choices.length === 0) {
    throw new Error('oneOf() requires a non-empty array of choices');
  }
  return define('enum', (raw, name) => {
    if (!choices.includes(raw)) {
      throw new Error(`"${name}" must be one of [${choices.join(', ')}], got "${raw}"`);
    }
    return raw;
  }, opts);
}

/**
 * A JSON-encoded value, parsed into an object/array/primitive.
 * @param {{ default?: any, optional?: boolean }} [opts]
 */
export function json(opts = {}) {
  return define('json', (raw, name) => {
    try {
      return JSON.parse(raw);
    } catch {
      throw new Error(`"${name}" must be valid JSON`);
    }
  }, opts);
}

/**
 * Validate an environment against a schema of validators.
 *
 * Collects *every* problem and throws a single {@link EnvError} listing them
 * all, so you fix your config in one pass. On success returns a frozen object
 * with coerced, validated values.
 *
 * @template {Record<string, Validator>} S
 * @param {S} schema  Map of env var name -> validator (str/num/bool/...).
 * @param {Record<string, string | undefined>} [source=process.env]
 * @returns {{ [K in keyof S]: any }}
 * @throws {EnvError}
 *
 * @example
 * const env = validateEnv({
 *   NODE_ENV: oneOf(['development', 'production', 'test'], { default: 'development' }),
 *   PORT: port({ default: 3000 }),
 *   DATABASE_URL: url({ protocols: ['postgres', 'mysql', 'mongodb'] }),
 *   API_KEY: str({ min: 16 }),
 *   ENABLE_CACHE: bool({ default: false }),
 * });
 */
export function validateEnv(schema, source = process.env) {
  if (!schema || typeof schema !== 'object') {
    throw new Error('validateEnv(schema): schema must be an object');
  }

  /** @type {Record<string, any>} */
  const result = {};
  /** @type {string[]} */
  const errors = [];

  for (const [name, validator] of Object.entries(schema)) {
    if (!validator || validator.__strictEnv !== true) {
      errors.push(`"${name}" has an invalid schema (use str(), num(), bool(), ...)`);
      continue;
    }

    const raw = source[name];
    const isPresent = raw !== undefined && raw !== null;

    if (!isPresent) {
      if ('default' in validator.opts) {
        result[name] = validator.opts.default;
      } else if (validator.opts.optional) {
        result[name] = undefined;
      } else {
        errors.push(`"${name}" is required but was not set`);
      }
      continue;
    }

    try {
      result[name] = validator.parse(String(raw), name);
    } catch (err) {
      errors.push(err.message);
    }
  }

  if (errors.length > 0) {
    const message =
      `Environment validation failed (${errors.length} ` +
      `${errors.length === 1 ? 'error' : 'errors'}):\n` +
      errors.map((e) => `  ✗ ${e}`).join('\n');
    throw new EnvError(message, errors);
  }

  return Object.freeze(result);
}

export default validateEnv;
