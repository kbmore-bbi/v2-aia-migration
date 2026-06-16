import { BODY_SX, SECONDARY_TEXT_SX, TYPOGRAPHY_TOKENS } from '@/config/typography-tokens';

export const MAPPINGS_BORDER_RADIUS = '10px';

/** Header cells — body typography token, secondary text color (matches mapping table). */
export const mappingsHeaderCellSx = {
  ...BODY_SX,
  color: TYPOGRAPHY_TOKENS.secondaryText.color,
  textTransform: 'uppercase' as const,
  letterSpacing: '0.08em',
  fontWeight: 600,
};

/** Body cells — secondary text typography token, body color (matches mapping table). */
export const mappingsBodyCellSx = {
  ...SECONDARY_TEXT_SX,
  color: TYPOGRAPHY_TOKENS.body.color,
};

export const mappingsMutedTextSx = {
  ...SECONDARY_TEXT_SX,
  color: TYPOGRAPHY_TOKENS.secondaryText.color,
};

export const mappingsBodyEmphasisSx = {
  ...SECONDARY_TEXT_SX,
  color: TYPOGRAPHY_TOKENS.body.color,
  fontWeight: 600,
};

/** @deprecated Use mappingsBodyCellSx */
export const MAPPINGS_FONT_SIZE = `${TYPOGRAPHY_TOKENS.secondaryText.fontSize}px`;
/** @deprecated Use mappingsBodyCellSx */
export const MAPPINGS_CELL_FONT_SIZE = `${TYPOGRAPHY_TOKENS.secondaryText.fontSize}px`;
/** @deprecated Use mappingsHeaderCellSx */
export const mappingsHeaderTextSx = mappingsHeaderCellSx;
/** @deprecated Use mappingsBodyCellSx */
export const mappingsCellTextSx = mappingsBodyCellSx;
