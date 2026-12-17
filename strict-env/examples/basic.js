/**
 * Runnable example. Try it:
 *
 *   node examples/basic.js
 *     -> fails, because required vars are missing (that's the point)
 *
 *   PORT=8080 DATABASE_URL=postgres://localhost/app API_KEY=supersecretapikey123 \
 *   ADMIN_EMAIL=admin@example.com node examples/basic.js
 *     -> boots with a validated, typed config
 */
import { validateEnv, EnvError, str, num, bool, port, url, email, oneOf } from '../src/index.js';

try {
  const env = validateEnv({
    NODE_ENV: oneOf(['development', 'production', 'test'], { default: 'development' }),
    PORT: port({ default: 3000 }),
    DATABASE_URL: url({ protocols: ['postgres', 'mysql', 'mongodb'] }),
    API_KEY: str({ min: 16 }),
    ADMIN_EMAIL: email(),
    ENABLE_CACHE: bool({ default: false }),
    MAX_UPLOAD_MB: num({ int: true, min: 1, max: 100, default: 25 }),
  });

  console.log('Config OK:');
  console.log(env);
  console.log(`\ntypeof PORT = ${typeof env.PORT}, typeof ENABLE_CACHE = ${typeof env.ENABLE_CACHE}`);
} catch (err) {
  if (err instanceof EnvError) {
    console.error(err.message);
    process.exit(1);
  }
  throw err;
}
