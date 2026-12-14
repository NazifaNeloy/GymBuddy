import { cancelRestTimerAlert, scheduleRestTimerAlert } from '../services/notifications';
import { getRemainingSeconds } from '../utils/restTimer';
import { useRestTimerStore } from './restTimerStore';

jest.mock('../services/notifications', () => ({
  scheduleRestTimerAlert: jest.fn(async () => true),
  cancelRestTimerAlert: jest.fn(async () => {}),
}));

const store = () => useRestTimerStore.getState();
const left = () => getRemainingSeconds(store().timer);
const rest = (extra = {}) => store().start({ workoutId: 'w1', setId: 's1', seconds: 90, ...extra });

beforeEach(async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 14, 12) });
  await store().clear();
  jest.clearAllMocks();
});
afterEach(() => jest.useRealTimers());

it('counts down from the time rest started and schedules the alert', async () => {
  await rest();
  expect(scheduleRestTimerAlert).toHaveBeenCalledWith(90);
  expect(store()).toMatchObject({ workoutId: 'w1', setId: 's1', alertScheduled: true });
  jest.setSystemTime(Date.now() + 60_000);
  expect(left()).toBe(30);
});

it('moves the alert when pausing, resuming and adding time', async () => {
  await rest();
  jest.setSystemTime(Date.now() + 30_000);
  await store().pause();
  expect(cancelRestTimerAlert).toHaveBeenCalledTimes(1);
  expect(store().alertScheduled).toBe(false);

  jest.setSystemTime(Date.now() + 600_000);
  await store().resume();
  expect(scheduleRestTimerAlert).toHaveBeenLastCalledWith(60);
  await store().add(15);
  expect(scheduleRestTimerAlert).toHaveBeenLastCalledWith(75);
});

it('adds time after rest has already ended', async () => {
  await rest({ seconds: 10 });
  jest.setSystemTime(Date.now() + 40_000);
  await store().add(15);
  expect(left()).toBe(15);
});

it('a quick start and skip leaves no alert behind, even if scheduling is slow', async () => {
  const calls = [];
  scheduleRestTimerAlert.mockImplementationOnce(async () => {
    for (let i = 0; i < 5; i += 1) await Promise.resolve();
    calls.push('scheduled');
    return true;
  });
  cancelRestTimerAlert.mockImplementation(async () => void calls.push('cancelled'));
  rest();
  await Promise.resolve();
  await Promise.resolve();
  await store().clear();
  expect(calls[calls.length - 1]).toBe('cancelled');
  expect(store()).toMatchObject({ workoutId: null, alertScheduled: false });
  expect(store().timer.status).toBe('idle');
});

it('only the set that started the rest can cancel it', async () => {
  await rest({ setId: 's2' });
  await store().clearForSet('s1');
  expect(store().timer.status).toBe('running');
  await store().clearForSet('s2');
  expect(store().timer.status).toBe('idle');
});

it('0 seconds of rest in the routine means no timer', async () => {
  await rest();
  await rest({ seconds: 0 });
  expect(store().timer.status).toBe('idle');
});

it('keeps counting on screen when the alert cannot be scheduled', async () => {
  scheduleRestTimerAlert.mockRejectedValueOnce(new Error('no alarms'));
  await rest();
  expect(store().alertScheduled).toBe(false);
  expect(left()).toBe(90);
});
