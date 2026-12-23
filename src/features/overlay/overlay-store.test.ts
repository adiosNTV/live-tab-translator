import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createOverlayStore } from './overlay-store';

describe('overlay store', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('notifies subscribers and clears text after silence', () => {
    const store = createOverlayStore(4000);
    const listener = vi.fn();
    store.subscribe(listener);
    store.setText('hello');
    vi.advanceTimersByTime(3000);
    store.setText('hello world'); // new text restarts the timer
    vi.advanceTimersByTime(3999);
    expect(store.getState().text).toBe('hello world');
    vi.advanceTimersByTime(1);
    expect(store.getState().text).toBe('');
    expect(listener).toHaveBeenCalledTimes(3);
  });

  it('tracks status messages', () => {
    const store = createOverlayStore();
    store.setStatus('error', 'API key not valid');
    expect(store.getState()).toMatchObject({ status: 'error', message: 'API key not valid' });
  });
});
