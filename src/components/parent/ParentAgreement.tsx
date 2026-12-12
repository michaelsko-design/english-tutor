import React from 'react';
import type { ThemeDefinition } from '../../themes/themeRegistry';

const TERMS_PAGE_PATH = '/terms/';
const PRIVACY_PAGE_PATH = '/privacy/';

interface ParentAgreementProps {
  theme: ThemeDefinition;
  hasAgreed: boolean;
  onChange: (hasAgreed: boolean) => void;
}

/** The parent's own agreement to the terms and the privacy notice (and being over 18), ticked by hand. */
export const ParentAgreement: React.FC<ParentAgreementProps> = ({ theme, hasAgreed, onChange }) => (
  <label className={`flex items-start gap-2 p-2.5 rounded-2xl text-xs font-bold leading-relaxed ${theme.inputBgClass}`}>
    <input type="checkbox" checked={hasAgreed} onChange={(e) => onChange(e.target.checked)} className="w-5 h-5 shrink-0 mt-0.5" />
    <span>
      קראתי ואני מסכים/ה ל
      <a href={TERMS_PAGE_PATH} target="_blank" rel="noopener" className="underline">
        תנאי השימוש
      </a>
      {' '}ול
      <a href={PRIVACY_PAGE_PATH} target="_blank" rel="noopener" className="underline">
        מדיניות הפרטיות
      </a>
      , ואני מעל גיל 18.
    </span>
  </label>
);
