/** One thing the background job does on every run. Must be safe to run twice, or on two servers at once. */
export interface HousekeepingTask {
  /** Returns how many things it changed. */
  run(): Promise<number>;
}

/** Injection token for the tasks, in the order they run. */
export const HOUSEKEEPING_TASKS = Symbol('HOUSEKEEPING_TASKS');
