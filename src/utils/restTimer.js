/**
 * Pure, timestamp-based rest timer state machine.
 * Stores target timestamps (endsAtMs) rather than tick counters so backgrounding never drifts.
 */

export function createRestTimer() {
  return {
    status: 'idle',
    totalSeconds: 0,
    startedAtMs: null,
    endsAtMs: null,
    remainingMs: 0,
  };
}

/** Remaining milliseconds at `now`. */
export function getRemainingMs(timer, now = Date.now()) {
  if (!timer) return 0;
  if (timer.status === 'running') return Math.max(0, (timer.endsAtMs ?? 0) - now);
  if (timer.status === 'paused') return Math.max(0, timer.remainingMs ?? 0);
  return 0;
}

/** Remaining whole seconds rounded up (100ms left -> 1s; 0ms -> 0s). */
export function getRemainingSeconds(timer, now = Date.now()) {
  const ms = getRemainingMs(timer, now);
  return ms <= 0 ? 0 : Math.ceil(ms / 1000);
}

/** Sync a running timer with the current clock, marking it 'finished' once elapsed. */
export function syncRestTimer(timer, now = Date.now()) {
  if (!timer) return createRestTimer();
  if (timer.status !== 'running') return timer;
  const rem = getRemainingMs(timer, now);
  if (rem > 0) return timer;
  return {
    ...timer,
    status: 'finished',
    remainingMs: 0,
  };
}

/** Start a countdown for `seconds` from `now`. */
export function startRestTimer(seconds, now = Date.now()) {
  const totalSeconds = Math.max(0, Math.round(Number(seconds) || 0));
  if (totalSeconds === 0) {
    return {
      status: 'finished',
      totalSeconds: 0,
      startedAtMs: now,
      endsAtMs: now,
      remainingMs: 0,
    };
  }
  const durationMs = totalSeconds * 1000;
  return {
    status: 'running',
    totalSeconds,
    startedAtMs: now,
    endsAtMs: now + durationMs,
    remainingMs: durationMs,
  };
}

/** Pause a running timer at `now`, freezing remaining milliseconds. */
export function pauseRestTimer(timer, now = Date.now()) {
  const synced = syncRestTimer(timer, now);
  if (synced.status !== 'running') return synced;
  const remainingMs = getRemainingMs(synced, now);
  return {
    ...synced,
    status: 'paused',
    endsAtMs: null,
    remainingMs,
  };
}

/** Resume a paused timer from `now` using its frozen remaining milliseconds. */
export function resumeRestTimer(timer, now = Date.now()) {
  if (!timer || timer.status !== 'paused') return timer ?? createRestTimer();
  if (timer.remainingMs <= 0) {
    return { ...timer, status: 'finished', endsAtMs: now, remainingMs: 0 };
  }
  return {
    ...timer,
    status: 'running',
    endsAtMs: now + timer.remainingMs,
  };
}

/**
 * Add (or subtract) seconds on an active or just-finished timer (default +15s).
 * Clamps remaining time at 0; adding positive time to a finished timer restarts running for that duration.
 */
export function addRestTime(timer, deltaSeconds = 15, now = Date.now()) {
  if (!timer || timer.status === 'idle') return createRestTimer();
  const deltaMs = Math.round((Number(deltaSeconds) || 0) * 1000);
  const currentMs = timer.status === 'finished' ? 0 : getRemainingMs(timer, now);
  const nextMs = Math.max(0, currentMs + deltaMs);

  if (nextMs === 0) {
    return {
      ...timer,
      status: 'finished',
      endsAtMs: now,
      remainingMs: 0,
    };
  }

  const nextTotal = Math.max(timer.totalSeconds, Math.ceil(nextMs / 1000));
  if (timer.status === 'paused') {
    return {
      ...timer,
      totalSeconds: nextTotal,
      remainingMs: nextMs,
    };
  }

  return {
    ...timer,
    status: 'running',
    totalSeconds: nextTotal,
    startedAtMs: timer.startedAtMs ?? now,
    endsAtMs: now + nextMs,
    remainingMs: nextMs,
  };
}

/** Cancel/skip the rest timer back to idle. */
export function skipRestTimer() {
  return createRestTimer();
}
