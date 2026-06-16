"use client";
import { AiaAvatar, AiaBox, AiaButton, AiaTableBody, AiaTableCellPrimitive, AiaTableContainer, AiaTableHead, AiaTablePrimitive, AiaTableRowPrimitive } from '@/components/ui';
import { AiaText } from '@/components/ui/aia-text';

import {
  AutoAwesomeRoundedIcon,
  EastRoundedIcon,
  GridViewRoundedIcon,
} from '@/utils/icons';

import type { AllMappingListItem } from "./all-mappings-data";
import MappingStatusBadge from "./mapping-status-badge";
import {
  MAPPINGS_BORDER_RADIUS,
  MAPPINGS_CELL_FONT_SIZE,
  mappingsCellTextSx,
  mappingsHeaderTextSx,
} from "./mappings-ui-styles";

const TABLE_COLUMNS = [
  { key: "index", label: "#", align: "left" as const },
  { key: "mapping", label: "MAPPING", align: "left" as const },
  { key: "aiSummary", label: "AI SUMMARY", align: "left" as const },
  { key: "createdBy", label: "CREATED BY", align: "left" as const },
  { key: "dateTime", label: "DATE & TIME", align: "left" as const },
  { key: "open", label: "OPEN", align: "right" as const },
];

const cellTextSx = {
  ...mappingsCellTextSx,
  color: "#475569",
};

const cellTitleSx = {
  ...mappingsCellTextSx,
  color: "#111827",
  fontWeight: 600,
};

const createdByNameSx = {
  fontSize: "14px",
  fontWeight: 500,
  color: "#111827",
  lineHeight: 1.45,
};

type AllMappingsTableProps = {
  rows: AllMappingListItem[];
  onOpen: (item: AllMappingListItem) => void;
};

export default function AllMappingsTable({ rows, onOpen }: AllMappingsTableProps) {
  return (
    <AiaTableContainer
      sx={{
        maxHeight: "calc(100vh - 320px)",
        overflow: "auto",
        "& table": {
          minWidth: 1100,
        },
        "& .MuiTableCell-root": {
          borderBottom: "1px solid #F1F5F9",
          py: 1.5,
          px: 1.5,
          verticalAlign: "top",
          ...mappingsCellTextSx,
        },
        "& .MuiTableHead-root .MuiTableCell-root": {
          borderBottom: "1px solid #E5E7EB",
          py: 1.25,
          ...mappingsHeaderTextSx,
          color: "#94A3B8",
          backgroundColor: "#FAFBFC",
          textTransform: "uppercase",
          position: "sticky",
          top: 0,
          zIndex: 1,
        },
      }}
    >
      <AiaTablePrimitive size="small" stickyHeader>
        <AiaTableHead>
          <AiaTableRowPrimitive>
            {TABLE_COLUMNS.map((column) => (
              <AiaTableCellPrimitive key={column.key} align={column.align}>
                {column.label}
              </AiaTableCellPrimitive>
            ))}
          </AiaTableRowPrimitive>
        </AiaTableHead>
        <AiaTableBody>
        {rows.map((item) => (
          <AiaTableRowPrimitive key={item.id} hover>
            <AiaTableCellPrimitive sx={{ width: 40, color: "#94A3B8" }}>
              {item.index}
            </AiaTableCellPrimitive>

            <AiaTableCellPrimitive sx={{ minWidth: 260 }}>
              <AiaBox className="flex items-start gap-2">
                <AiaBox
                  className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center"
                  sx={{
                    backgroundColor: "#F3F4F6",
                    color: "#6B7280",
                    borderRadius: MAPPINGS_BORDER_RADIUS,
                  }}
                >
                  <GridViewRoundedIcon sx={{ fontSize: 14 }} />
                </AiaBox>

                <AiaBox className="min-w-0">
                  <AiaText sx={{ ...cellTitleSx, textTransform: "uppercase" }}>
                    {item.name}
                  </AiaText>
                  <AiaText className="mt-0.5" sx={cellTextSx}>
                    {item.qualifiedName}
                  </AiaText>
                  <AiaBox className="mt-1.5 flex flex-wrap items-center gap-2">
                    <MappingStatusBadge status={item.status} />
                    <AiaText sx={{ ...cellTextSx, color: "#94A3B8" }}>
                      {item.projectName}
                    </AiaText>
                  </AiaBox>
                </AiaBox>
              </AiaBox>
            </AiaTableCellPrimitive>

            <AiaTableCellPrimitive sx={{ minWidth: 300, maxWidth: 400 }}>
              <AiaBox className="flex items-start gap-1.5">
                <AutoAwesomeRoundedIcon
                  sx={{ fontSize: 12, color: "#6366F1", mt: "1px", flexShrink: 0 }}
                />
                <AiaText sx={cellTextSx}>{item.aiSummary}</AiaText>
              </AiaBox>
            </AiaTableCellPrimitive>

            <AiaTableCellPrimitive sx={{ minWidth: 160 }}>
              <AiaBox className="flex items-center gap-2">
                <AiaAvatar
                  sx={{
                    width: 28,
                    height: 28,
                    bgcolor: "#111827",
                    color: "#FFFFFF",
                    fontSize: 11,
                    fontWeight: 700,
                  }}
                >
                  {item.createdBy.initials}
                </AiaAvatar>
                <AiaText sx={createdByNameSx}>{item.createdBy.name}</AiaText>
              </AiaBox>
            </AiaTableCellPrimitive>

            <AiaTableCellPrimitive sx={{ minWidth: 130, whiteSpace: "nowrap" }}>
              <AiaText sx={cellTitleSx}>{item.createdAt}</AiaText>
              <AiaText className="mt-0.5" sx={{ ...cellTextSx, color: "#94A3B8" }}>
                {item.relativeTime}
              </AiaText>
            </AiaTableCellPrimitive>

            <AiaTableCellPrimitive align="right" sx={{ width: 96 }}>
              <AiaButton
                variant="contained"
                endIcon={<EastRoundedIcon sx={{ fontSize: 12, color: "#FFFFFF" }} />}
                onClick={() => onOpen(item)}
                sx={{
                  minWidth: 72,
                  height: 28,
                  px: 1.25,
                  bgcolor: "#111827",
                  color: "#FFFFFF",
                  border: "1px solid #111827",
                  borderRadius: MAPPINGS_BORDER_RADIUS,
                  textTransform: "none",
                  fontSize: MAPPINGS_CELL_FONT_SIZE,
                  fontWeight: 700,
                  boxShadow: "none",
                  "&:hover": {
                    bgcolor: "#1F2937",
                    borderColor: "#1F2937",
                    boxShadow: "none",
                  },
                }}
              >
                Open
              </AiaButton>
            </AiaTableCellPrimitive>
          </AiaTableRowPrimitive>
        ))}
        </AiaTableBody>
      </AiaTablePrimitive>
    </AiaTableContainer>
  );
}
