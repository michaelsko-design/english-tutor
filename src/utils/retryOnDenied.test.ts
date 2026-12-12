import { describe, expect, it, vi } from 'vitest';
import { retryOnDenied } from './retryOnDenied';

const denied = Object.assign(new Error('denied'), { code: 'permission-denied' });

describe('retryOnDenied', () => {
  it('returns the value of a read that works the first time', async () => {
    const read = vi.fn().mockResolvedValue(true);
    await expect(retryOnDenied(read, 2, 0)).resolves.toBe(true);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('reads again after a refusal and returns the later value', async () => {
    const read = vi.fn().mockRejectedValueOnce(denied).mockResolvedValue(true);
    await expect(retryOnDenied(read, 2, 0)).resolves.toBe(true);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('throws the refusal once the retries are used up', async () => {
    const read = vi.fn().mockRejectedValue(denied);
    await expect(retryOnDenied(read, 2, 0)).rejects.toBe(denied);
    expect(read).toHaveBeenCalledTimes(3);
  });

  it('never retries another error', async () => {
    const offline = Object.assign(new Error('offline'), { code: 'unavailable' });
    const read = vi.fn().mockRejectedValue(offline);
    await expect(retryOnDenied(read, 2, 0)).rejects.toBe(offline);
    expect(read).toHaveBeenCalledTimes(1);
  });
});
