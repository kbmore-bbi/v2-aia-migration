'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import type { SxProps, Theme } from '@mui/material/styles';

import { AiaBox, AiaButton, AiaTableCellPrimitive } from '@/components/ui';
import { AiaInput } from '@/components/ui/aia-input';
import { aiaTableCellSx } from '@/components/ui/aia-table';
import { TYPOGRAPHY_TOKENS, tokenLineHeight } from '@/config/typography-tokens';
import {
  MAPPING_TABLE_SECONDARY_INPUT_SX,
  MAPPING_TABLE_SECONDARY_INPUT_TYPOGRAPHY,
} from '../mapping-table-styles';

const COLLAPSED_MAX_ROWS = 3;
const INPUT_PADDING_Y_PX = 8;
const FONT_SIZE_PX = TYPOGRAPHY_TOKENS.secondaryText.fontSize;
const LINE_HEIGHT = tokenLineHeight(TYPOGRAPHY_TOKENS.secondaryText);
const LINE_HEIGHT_PX = Math.round(FONT_SIZE_PX * LINE_HEIGHT);
const COLLAPSED_TEXTAREA_MAX_HEIGHT_PX =
  LINE_HEIGHT_PX * COLLAPSED_MAX_ROWS + INPUT_PADDING_Y_PX * 2;

type MappingExpandableTextCellProps = {
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  width?: number | string;
  minWidth?: number | string;
  inputSx?: SxProps<Theme>;
  sx?: SxProps<Theme>;
};

function measureNeedsExpansion(textarea: HTMLTextAreaElement): boolean {
  const clone = textarea.cloneNode(false) as HTMLTextAreaElement;
  clone.value = textarea.value;
  clone.style.cssText = [
    'position:absolute',
    'visibility:hidden',
    'height:auto',
    'max-height:none',
    'overflow:hidden',
    `width:${textarea.clientWidth}px`,
    `font-size:${FONT_SIZE_PX}px`,
    `line-height:${LINE_HEIGHT_PX}px`,
    `padding:${INPUT_PADDING_Y_PX}px 14px`,
    'border:0',
    'box-sizing:border-box',
    'white-space:pre-wrap',
    'overflow-wrap:anywhere',
  ].join(';');
  document.body.appendChild(clone);
  const fullHeight = clone.scrollHeight;
  document.body.removeChild(clone);
  return fullHeight > COLLAPSED_TEXTAREA_MAX_HEIGHT_PX + 1;
}

export const MappingExpandableTextCell = ({
  placeholder,
  value,
  onChange,
  width,
  minWidth,
  inputSx,
  sx,
}: MappingExpandableTextCellProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [canExpand, setCanExpand] = useState(false);

  useLayoutEffect(() => {
    const textarea = containerRef.current?.querySelector('textarea');
    if (!textarea) {
      setCanExpand(false);
      return;
    }

    const needsExpansion = measureNeedsExpansion(textarea);
    setCanExpand(needsExpansion);
    if (!needsExpansion && expanded) {
      setExpanded(false);
    }
  }, [value, expanded, width]);

  return (
    <AiaTableCellPrimitive sx={aiaTableCellSx({ width, minWidth, sx }, { overflow: 'visible' })}>
      <AiaBox
        ref={containerRef}
        sx={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'stretch',
          gap: 0.5,
          width: '100%',
          minWidth: 0,
        }}
      >
        <AiaInput
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          size="small"
          fullWidth
          multiline
          minRows={1}
          maxRows={expanded ? 20 : COLLAPSED_MAX_ROWS}
          sx={[
            MAPPING_TABLE_SECONDARY_INPUT_SX,
            ...(inputSx ? (Array.isArray(inputSx) ? inputSx : [inputSx]) : []),
            {
              '& .MuiOutlinedInput-root': {
                ...MAPPING_TABLE_SECONDARY_INPUT_TYPOGRAPHY,
                alignItems: 'flex-start',
                minHeight: 0,
                borderRadius: '6px',
                bgcolor: '#fff',
                py: '0 !important',
              },
              '& .MuiInputBase-input, & .MuiInputBase-inputMultiline': {
                ...MAPPING_TABLE_SECONDARY_INPUT_TYPOGRAPHY,
                fontSize: `${FONT_SIZE_PX}px !important`,
                lineHeight: `${LINE_HEIGHT_PX}px !important`,
                paddingTop: `${INPUT_PADDING_Y_PX}px !important`,
                paddingBottom: `${INPUT_PADDING_Y_PX}px !important`,
                whiteSpace: 'pre-wrap',
                overflowWrap: 'anywhere',
                overflowX: 'hidden !important',
                overflowY: 'hidden !important',
                boxSizing: 'border-box',
                ...(!expanded
                  ? {
                      maxHeight: `${COLLAPSED_TEXTAREA_MAX_HEIGHT_PX}px !important`,
                      height: 'auto !important',
                    }
                  : null),
              },
              '& .MuiOutlinedInput-notchedOutline': {
                borderColor: '#e5e7eb',
              },
            },
          ]}
        />
        <AiaButton
          type="button"
          variant="text"
          color="primary"
          size="small"
          fullWidth
          disabled={!canExpand && !expanded}
          onClick={() => setExpanded((prev) => !prev)}
          sx={{
            minWidth: 0,
            boxShadow: 'none',
            flexShrink: 0,
            textTransform: 'none',
            fontSize: '0.72rem',
            fontWeight: 600,
            color: 'var(--aia-primary-bg-color)',
            bgcolor: 'transparent',
            '&:hover': {
              bgcolor: 'color-mix(in srgb, var(--aia-primary-bg-color) 8%, transparent)',
            },
            '&.Mui-disabled': {
              color: '#94a3b8',
            },
          }}
        >
          {expanded ? 'View less' : 'View more'}
        </AiaButton>
      </AiaBox>
    </AiaTableCellPrimitive>
  );
};
