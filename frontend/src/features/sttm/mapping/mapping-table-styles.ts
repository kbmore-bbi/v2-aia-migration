import {
  aiaDataTableSx,
  AIA_DATA_TABLE_BODY_CELL_SX,
  AIA_DATA_TABLE_FILTER_CONTROL_ROOT_SX,
  AIA_DATA_TABLE_HEADER_CELL_SX,
  AIA_DATA_TABLE_ROW_SX,
  AIA_DATA_TABLE_SECONDARY_INPUT_TYPOGRAPHY,
} from '@/components/ui/aia-table/aia-data-table-styles';

export {
  AIA_DATA_TABLE_BODY_CELL_SX as MAPPING_TABLE_BODY_CELL_SX,
  AIA_DATA_TABLE_BODY_TEXT_SX as MAPPING_TABLE_BODY_TEXT_SX,
  AIA_DATA_TABLE_CONTAINER_SX as MAPPING_TABLE_CONTAINER_SX,
  AIA_DATA_TABLE_FILTER_CONTROL_HEIGHT as MAPPING_TABLE_FILTER_CONTROL_HEIGHT,
  AIA_DATA_TABLE_FILTER_CONTROL_ROOT_SX as MAPPING_TABLE_FILTER_CONTROL_ROOT_SX,
  AIA_DATA_TABLE_FILTER_INPUT_SX as MAPPING_TABLE_FILTER_INPUT_SX,
  AIA_DATA_TABLE_FILTER_SELECT_SX as MAPPING_TABLE_FILTER_SELECT_SX,
  AIA_DATA_TABLE_PAGINATION_SX as MAPPING_TABLE_PAGINATION_SX,
  AIA_DATA_TABLE_SCROLLBAR_SX as MAPPING_TABLE_SCROLLBAR_SX,
  AIA_DATA_TABLE_SEARCH_ROW_CELL_SX as MAPPING_TABLE_SEARCH_ROW_CELL_SX,
  AIA_DATA_TABLE_SEARCH_ROW_HEIGHT as MAPPING_TABLE_SEARCH_ROW_HEIGHT,
  AIA_DATA_TABLE_SECONDARY_INPUT_SX as MAPPING_TABLE_SECONDARY_INPUT_SX,
  AIA_DATA_TABLE_SECONDARY_INPUT_TYPOGRAPHY as MAPPING_TABLE_SECONDARY_INPUT_TYPOGRAPHY,
} from '@/components/ui/aia-table/aia-data-table-styles';

/** Compact column-label header row for the mapping table. */
export const MAPPING_TABLE_HEADER_ROW_HEIGHT = 36;

/** Matches source column layout: mode buttons (26px) + gap (4.4px / theme 0.55) + input (38px). */
export const MAPPING_SOURCE_COLUMN_BUTTON_ROW_HEIGHT = 26;
export const MAPPING_SOURCE_COLUMN_INPUT_MIN_HEIGHT = 38;
export const MAPPING_SOURCE_COLUMN_ROW_GAP_PX = 4.4;
export const MAPPING_SOURCE_COLUMN_DEFAULT_HEIGHT_PX = Math.ceil(
  MAPPING_SOURCE_COLUMN_BUTTON_ROW_HEIGHT
  + MAPPING_SOURCE_COLUMN_ROW_GAP_PX
  + MAPPING_SOURCE_COLUMN_INPUT_MIN_HEIGHT,
);

/** Body cell vertical padding (theme py: 1.2 → 9.6px each side). */
export const MAPPING_TABLE_BODY_CELL_PADDING_Y_PX = 20;

/** Source-column height is the default min height for every mapping body cell. */
export const MAPPING_TABLE_BODY_ROW_MIN_HEIGHT_PX =
  MAPPING_SOURCE_COLUMN_DEFAULT_HEIGHT_PX + MAPPING_TABLE_BODY_CELL_PADDING_Y_PX;

export const MAPPING_TABLE_HEADER_CELL_SX = {
  ...AIA_DATA_TABLE_HEADER_CELL_SX,
  minHeight: MAPPING_TABLE_HEADER_ROW_HEIGHT,
  height: MAPPING_TABLE_HEADER_ROW_HEIGHT,
  py: 0.5,
  px: 1.25,
  lineHeight: 1.2,
  textAlign: 'center' as const,
} as const;
/** Body rows size to cell content; data is centered horizontally and vertically. */
export const MAPPING_TABLE_ROW_SX = {
  ...AIA_DATA_TABLE_ROW_SX,
  height: 'auto',
  minHeight: MAPPING_TABLE_BODY_ROW_MIN_HEIGHT_PX,
  '& > .MuiTableCell-root': {
    height: 'auto',
    minHeight: MAPPING_TABLE_BODY_ROW_MIN_HEIGHT_PX,
    verticalAlign: 'middle',
    textAlign: 'center',
  },
} as const;

export function mappingTableSx(minWidth: number) {
  return {
    ...aiaDataTableSx(minWidth),
    '& .MuiTableBody-root .MuiTableRow-root': {
      height: 'auto',
      minHeight: MAPPING_TABLE_BODY_ROW_MIN_HEIGHT_PX,
    },
    '& .MuiTableBody-root .MuiTableCell-root': {
      ...AIA_DATA_TABLE_BODY_CELL_SX,
      height: 'auto',
      minHeight: MAPPING_TABLE_BODY_ROW_MIN_HEIGHT_PX,
      verticalAlign: 'middle' as const,
      textAlign: 'center' as const,
    },
  };
}

export function scrollableMappingTableSx(minWidth: number) {
  return {
    ...mappingTableSx(minWidth),
    width: `max(100%, ${minWidth}px)`,
  };
}

export const MAPPING_TABLE_CHECKBOX_SX = {
  color: '#cbd5e1',
  '&.Mui-checked': {
    color: 'var(--color-primary)',
  },
  '&.MuiCheckbox-indeterminate': {
    color: 'var(--color-primary)',
  },
} as const;

export const MAPPING_SELECTION_BAR_SX = {
  px: 2,
  py: 1,
  bgcolor: 'var(--color-primary)',
  color: '#fff',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 2,
  borderBottom: '1px solid color-mix(in srgb, var(--color-primary) 75%, #000000)',
} as const;

/** Rule select and Pre-process icon on one row. */
export const MAPPING_PREPROCESS_RULE_ICON_BUTTON_WIDTH = 36;

export const MAPPING_PREPROCESS_RULE_ICON_BUTTON_SX = {
  width: MAPPING_PREPROCESS_RULE_ICON_BUTTON_WIDTH,
  height: MAPPING_PREPROCESS_RULE_ICON_BUTTON_WIDTH,
  minWidth: MAPPING_PREPROCESS_RULE_ICON_BUTTON_WIDTH,
  flexShrink: 0,
  border: '1px solid #e5e7eb',
  borderRadius: '6px',
  color: 'var(--aia-primary-bg-color)',
  bgcolor: '#fff',
  '&:hover': {
    bgcolor: 'color-mix(in srgb, var(--aia-primary-bg-color) 8%, #fff)',
  },
  '&.Mui-disabled': {
    color: '#cbd5e1',
    borderColor: '#e5e7eb',
  },
} as const;

export const MAPPING_PREPROCESS_RULE_ICON_BUTTON_SPACER_SX = {
  width: MAPPING_PREPROCESS_RULE_ICON_BUTTON_WIDTH,
  minWidth: MAPPING_PREPROCESS_RULE_ICON_BUTTON_WIDTH,
  flexShrink: 0,
} as const;

export const MAPPING_PREPROCESS_RULE_SELECT_WRAPPER_SX = {
  flex: '1 1 0',
  width: 0,
  minWidth: 0,
  maxWidth: '100%',
  '& .MuiAutocomplete-root': {
    width: '100%',
    minWidth: 0,
  },
} as const;

export const MAPPING_PREPROCESS_RULE_ROW_SX = {
  display: 'flex',
  flexDirection: 'row',
  alignItems: 'center',
  gap: 0.75,
  width: '100%',
  maxWidth: '100%',
  minWidth: 0,
} as const;

const preprocessRuleInputFieldSx = {
  width: '100% !important',
  minWidth: '0 !important',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
} as const;

export const MAPPING_PREPROCESS_RULE_SELECT_SX = {
  width: '100%',
  minWidth: 0,
  '& .MuiOutlinedInput-root': {
    width: '100%',
    minWidth: 0,
    height: 36,
    minHeight: 36,
  },
  '& .MuiInputBase-input, & .MuiAutocomplete-input': preprocessRuleInputFieldSx,
} as const;

export const MAPPING_PREPROCESS_RULE_FILTER_SX = {
  width: '100%',
  minWidth: 0,
  '& .MuiOutlinedInput-root': {
    ...AIA_DATA_TABLE_FILTER_CONTROL_ROOT_SX,
    width: '100%',
    minWidth: 0,
    height: 36,
    minHeight: 36,
    display: 'flex',
    alignItems: 'center',
    py: '0 !important',
    pr: '4px !important',
    borderRadius: '6px',
  },
  '& .MuiInputBase-input, & .MuiAutocomplete-input': {
    ...AIA_DATA_TABLE_SECONDARY_INPUT_TYPOGRAPHY,
    ...preprocessRuleInputFieldSx,
    py: '8px !important',
    pl: '12px !important',
  },
  '& .MuiOutlinedInput-notchedOutline': {
    borderColor: '#e5e7eb',
  },
} as const;
