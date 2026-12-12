/**
 * Right after a sign-in, Firestore can refuse a read for a moment (`permission-denied`): the tabs of a
 * browser share one Firestore connection, and another open tab may not have seen the new sign-in yet.
 * This runs `read` again after `delayMs`, up to `retries` more times, only for that refusal; any other
 * error, or the last refusal, is thrown as it was.
 */
export async function retryOnDenied<T>(read: () => Promise<T>, retries: number, delayMs: number): Promise<T> {
  try {
    return await read();
  } catch (error) {
    const isDenied = (error as { code?: string })?.code === 'permission-denied';
    if (!isDenied || retries <= 0) throw error;
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    return retryOnDenied(read, retries - 1, delayMs);
  }
}
