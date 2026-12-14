import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { cancelRestTimerAlert, scheduleRestTimerAlert } from '../services/notifications';
import { persistStorage } from '../services/storage/persistStorage';
import {
  addRestTime,
  createRestTimer,
  getRemainingMs,
  pauseRestTimer,
  resumeRestTimer,
  startRestTimer,
  syncRestTimer,
} from '../utils/restTimer';

const initialState = {
  timer: createRestTimer(),
  workoutId: null, // the workout this rest belongs to
  setId: null, // the set that started it
  alertScheduled: false, // a notification will announce the end
};

let alertJob = Promise.resolve();

/**
 * The rest between sets. It stores the time rest ends rather than counting down, and is persisted,
 * so it stays right while the app is in the background or after Android has closed it.
 * Screens work out the time left with utils/restTimer.
 */
export const useRestTimerStore = create(
  persist(
    (set, get) => {
      /**
       * Make the "rest is over" notification match the timer. Jobs run one at a time and each reads
       * the latest timer, so a quick start-then-skip can't leave an alert behind.
       * If scheduling fails the countdown on screen still works.
       */
      function syncAlert() {
        alertJob = alertJob.then(async () => {
          let alertScheduled = false;
          try {
            const { timer } = get();
            const seconds = timer.status === 'running' ? getRemainingMs(timer) / 1000 : 0;
            if (seconds >= 1) alertScheduled = await scheduleRestTimerAlert(seconds);
            else await cancelRestTimerAlert();
          } catch {
            alertScheduled = false;
          }
          set({ alertScheduled });
        });
        return alertJob;
      }

      const change = (next) => {
        set({ timer: next(syncRestTimer(get().timer)) });
        return syncAlert();
      };

      return {
        ...initialState,

        /** Start resting after a set, replacing any rest under way. 0 seconds means no rest. */
        start({ workoutId, setId, seconds }) {
          if (!(seconds > 0)) return get().clear();
          set({ timer: startRestTimer(seconds), workoutId, setId });
          return syncAlert();
        },
        pause: () => change((t) => pauseRestTimer(t)),
        resume: () => change((t) => resumeRestTimer(t)),
        add: (seconds = 15) => change((t) => addRestTime(t, seconds)),

        /** Stop resting (skip, or the workout ended). */
        clear() {
          set({ timer: createRestTimer(), workoutId: null, setId: null });
          return syncAlert();
        },

        /** The set was unticked or removed: stop the rest it started, but not a later one. */
        clearForSet(setId) {
          return get().setId === setId ? get().clear() : alertJob;
        },

        /** Schedule the alert for a rest already under way, after the user allowed notifications. */
        refreshAlert: syncAlert,
      };
    },
    {
      name: 'gymbuddy.restTimer.v1',
      storage: persistStorage,
      partialize: (s) => ({ timer: s.timer, workoutId: s.workoutId, setId: s.setId }),
    }
  )
);
