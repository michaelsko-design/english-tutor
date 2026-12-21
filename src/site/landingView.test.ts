import { describe, expect, it } from 'vitest';
import { landingViewEvent } from './landingView';

describe('landingViewEvent', () => {
  it("counts the parents' page under each of its addresses", () => {
    expect(landingViewEvent('/parents/')).toBe('landing_parents_view');
    expect(landingViewEvent('/parents')).toBe('landing_parents_view');
    expect(landingViewEvent('/parents/index.html')).toBe('landing_parents_view');
  });

  it("counts the kids' page on its own", () => {
    expect(landingViewEvent('/kids/')).toBe('landing_kids_view');
  });

  it('counts no other page', () => {
    expect(landingViewEvent('/terms/')).toBeNull();
    expect(landingViewEvent('/privacy/')).toBeNull();
    expect(landingViewEvent('/')).toBeNull();
    expect(landingViewEvent('/parents/extra')).toBeNull();
  });
});
