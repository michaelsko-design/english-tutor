import { resolveTheme, type ThemeDefinition } from '../../themes/themeRegistry';

const baseTheme = resolveTheme('cozy-studio');

/**
 * Warm Nordic theme for the parent portal (Option D): sand/linen canvas, crisp white cards with
 * warm stone borders, espresso ink, and restrained deep navy accents.
 */
export const PARENT_THEME: ThemeDefinition = {
  ...baseTheme,
  pageBgClass: 'bg-[#F6F3EE] text-[#1C1917]',
  cardBgClass: 'bg-white border border-[#E7E2D8] shadow-[0_2px_10px_rgba(28,25,23,0.04)]',
  heroCardClass: 'bg-[#FAF8F4] border border-[#E7E2D8] shadow-sm',
  hudBgClass: 'bg-[#FBF9F5]/95 backdrop-blur-md border-b border-[#E7E2D8]',
  primaryBtnClass: 'bg-[#1E3A5F] hover:bg-[#172E4C] text-white shadow-sm active:scale-[0.99]',
  secondaryBtnClass: 'bg-[#F6F3EE] hover:bg-[#EFEAE0] text-[#44403C] border border-[#E7E2D8]',
  badgeClass: 'bg-[#F6F3EE] border border-[#E7E2D8] text-[#1E3A5F]',
  accentTextClass: 'text-[#1E3A5F]',
  mutedTextClass: 'text-[#78716C]',
  inputBgClass:
    'bg-white border border-[#D6CFC2] text-[#1C1917] focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/15',
};
