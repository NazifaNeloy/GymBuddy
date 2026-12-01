import {
  addRestTime,
  createRestTimer,
  getRemainingMs,
  getRemainingSeconds,
  pauseRestTimer,
  resumeRestTimer,
  skipRestTimer,
  startRestTimer,
  syncRestTimer,
} from './restTimer';

describe('restTimer', () => {
  it('starts idle and counts down accurately across backgrounding using timestamps', () => {
    expect(createRestTimer()).toMatchObject({ status: 'idle', totalSeconds: 0, remainingMs: 0 });

    const t0 = 1_000_000;
    const running = startRestTimer(90, t0);
    expect(running.status).toBe('running');
    expect(getRemainingSeconds(running, t0)).toBe(90);

    // Simulates app backgrounded for 42.2 seconds.
    expect(getRemainingMs(running, t0 + 42_200)).toBe(47_800);
    expect(getRemainingSeconds(running, t0 + 42_200)).toBe(48);

    // Past end time.
    expect(getRemainingSeconds(running, t0 + 95_000)).toBe(0);
    expect(syncRestTimer(running, t0 + 95_000).status).toBe('finished');
  });

  it('pauses and resumes without losing remaining time', () => {
    const t0 = 1_000_000;
    const running = startRestTimer(60, t0);
    const paused = pauseRestTimer(running, t0 + 20_000);

    expect(paused.status).toBe('paused');
    expect(getRemainingSeconds(paused, t0 + 50_000)).toBe(40); // frozen while paused

    const resumed = resumeRestTimer(paused, t0 + 120_000);
    expect(resumed.status).toBe('running');
    expect(getRemainingSeconds(resumed, t0 + 135_000)).toBe(25);
  });

  it('supports adding 15s while running, paused, or just finished', () => {
    const t0 = 1_000_000;
    const running = startRestTimer(30, t0);
    const extended = addRestTime(running, 15, t0 + 10_000);
    expect(getRemainingSeconds(extended, t0 + 10_000)).toBe(35);
    expect(extended.totalSeconds).toBe(35);

    const paused = pauseRestTimer(extended, t0 + 15_000);
    const pausedPlus = addRestTime(paused, 15, t0 + 20_000);
    expect(pausedPlus.status).toBe('paused');
    expect(getRemainingSeconds(pausedPlus, t0 + 20_000)).toBe(45);

    const finished = syncRestTimer(startRestTimer(10, t0), t0 + 15_000);
    const restarted = addRestTime(finished, 15, t0 + 16_000);
    expect(restarted.status).toBe('running');
    expect(getRemainingSeconds(restarted, t0 + 16_000)).toBe(15);

    expect(addRestTime(createRestTimer(), 15, t0).status).toBe('idle');
  });

  it('skips back to idle and handles zero-second start', () => {
    const running = startRestTimer(45, 5000);
    expect(skipRestTimer(running)).toMatchObject({ status: 'idle', totalSeconds: 0, remainingMs: 0 });
    expect(startRestTimer(0, 5000).status).toBe('finished');
  });
});
