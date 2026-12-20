const LEVELS = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

export function createLogger(minLevel = 'info') {
  const threshold = LEVELS[minLevel] ?? LEVELS.info;

  function emit(level, event, fields = {}) {
    if ((LEVELS[level] ?? 0) < threshold) return;

    const entry = {
      ts: new Date().toISOString(),
      level,
      event,
      ...fields,
    };

    const line = JSON.stringify(entry);
    if (level === 'error' || level === 'warn') {
      process.stderr.write(`${line}\n`);
    } else {
      process.stdout.write(`${line}\n`);
    }
  }

  return {
    debug: (event, fields) => emit('debug', event, fields),
    info: (event, fields) => emit('info', event, fields),
    warn: (event, fields) => emit('warn', event, fields),
    error: (event, fields) => emit('error', event, fields),
  };
}
