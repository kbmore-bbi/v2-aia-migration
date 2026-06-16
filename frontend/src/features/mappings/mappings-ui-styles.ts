import { TYPOGRAPHY_TOKENS, tokenLineHeight } from '@/config/typography-tokens';

export const MAPPINGS_FONT_SIZE = `${TYPOGRAPHY_TOKENS.secondaryText.fontSize}px`;
export const MAPPINGS_CELL_FONT_SIZE = `${TYPOGRAPHY_TOKENS.caption.fontSize}px`;
export const MAPPINGS_BORDER_RADIUS = '10px';

export const mappingsTextSx = {
  fontSize: MAPPINGS_FONT_SIZE,
  lineHeight: tokenLineHeight(TYPOGRAPHY_TOKENS.secondaryText),
} as const;

export const mappingsCellTextSx = {
  fontSize: MAPPINGS_CELL_FONT_SIZE,
  lineHeight: tokenLineHeight(TYPOGRAPHY_TOKENS.caption),
} as const;

export const mappingsHeaderTextSx = {
  fontSize: MAPPINGS_CELL_FONT_SIZE,
  fontWeight: 700,
  letterSpacing: '0.08em',
  lineHeight: tokenLineHeight(TYPOGRAPHY_TOKENS.caption),
} as const;
