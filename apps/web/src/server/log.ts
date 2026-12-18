import 'server-only';

// Structured logs (docs/tech/03#rules): one JSON line each, with room and round ids, never
// nicknames. Any field named like a secret is redacted.

const SECRET = /key|token|secret|password|authorization|cookie/i;
type Fields = Record<string, unknown>;

function line(level: 'info' | 'warn' | 'error', event: string, fields: Fields) {
  const safe = Object.fromEntries(
    Object.entries(fields).map(([name, value]) => [name, SECRET.test(name) ? '[redacted]' : value]),
  );
  const out = JSON.stringify({ level, event, at: new Date().toISOString(), ...safe });
  if (level === 'error') console.error(out);
  else if (level === 'warn') console.warn(out);
  else console.info(out);
}

export const log = {
  info: (event: string, fields: Fields = {}) => {
    line('info', event, fields);
  },
  warn: (event: string, fields: Fields = {}) => {
    line('warn', event, fields);
  },
  error: (event: string, fields: Fields = {}) => {
    line('error', event, fields);
  },
};
