import { describe, expect, it } from 'vitest';
import { isNewPin, NEW_PIN_LENGTH, pinToPassword } from './username';

describe('PINs', () => {
  it('takes a new PIN of exactly four digits', () => {
    expect(NEW_PIN_LENGTH).toBe(4);
    expect(isNewPin('1234')).toBe(true);
    expect(isNewPin(' 0007 ')).toBe(true);
    for (const pin of ['123', '12345', '12a4', '', '١٢٣٤']) expect(isNewPin(pin)).toBe(false);
  });

  it('pads a short PIN into a password Firebase accepts (six characters at least)', () => {
    const password = pinToPassword('1234');
    expect(password.length).toBeGreaterThanOrEqual(6);
    expect(password.startsWith('1234')).toBe(true);
    expect(pinToPassword(' 1234 ')).toBe(password);
    expect(pinToPassword('4321')).not.toBe(password);
  });

  it('keeps an older PIN of six characters or more as it is, so existing accounts still sign in', () => {
    expect(pinToPassword('123456')).toBe('123456');
    expect(pinToPassword(' secret7 ')).toBe('secret7');
  });
});
