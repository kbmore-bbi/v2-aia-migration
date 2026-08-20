"use client";

import { useMemo, useState } from "react";
import { AiaBox } from "@/components/ui";
import { AiaButton } from "@/components/ui/aia-button";
import { AiaText } from "@/components/ui/aia-text";
import { textStyleCssVars } from "@/config/typography-tokens";
import type { JoinConfig, TableMeta } from "@/features/sttm/types/sttm.types";
import {
  AddIcon,
  AllInclusiveIcon,
  DeleteOutlinedIcon,
  EditOutlinedIcon,
} from "@/utils/icons";

type JoinType = NonNullable<JoinConfig["joinType"]>;

type JoinDefinitionsModalProps = {
  isOpen: boolean;
  onClose: () => void;
  joins: JoinConfig[];
  tables: TableMeta[];
  onCreateJoin: () => void;
  onEditJoin: (join: JoinConfig) => void;
  onDeleteJoin: (joinId: string) => void;
};

const JOIN_TYPE_COLORS: Record<JoinType, { bg: string; fg: string }> = {
  INNER: { bg: "#111827", fg: "#ffffff" },
  LEFT: { bg: "#1e40af", fg: "#ffffff" },
  RIGHT: { bg: "#0d9488", fg: "#ffffff" },
  FULL: { bg: "#9333ea", fg: "#ffffff" },
};

const JOIN_TYPE_OPTIONS: JoinType[] = ["INNER", "LEFT", "RIGHT", "FULL"];

function tableDisplayName(table: TableMeta | undefined): string {
  if (!table) return "Table";
  const schema = table.schema?.trim();
  const name = table.name?.trim() || "Table";
  return schema ? `${schema}.${name}` : name;
}

function columnDisplayInfo(
  join: JoinConfig,
  side: "left" | "right",
): { column: string; extraCount: number } {
  const columns = (join.conditions ?? [])
    .map((condition) =>
      (side === "left" ? condition.leftColumn : condition.rightColumn)?.trim() ?? "",
    )
    .filter(Boolean);

  return {
    column: columns[0] || "—",
    extraCount: Math.max(0, columns.length - 1),
  };
}

function ColumnDisplayText({
  join,
  side,
}: {
  join: JoinConfig;
  side: "left" | "right";
}) {
  const { column, extraCount } = columnDisplayInfo(join, side);

  return (
    <AiaText sx={{ ...textStyleCssVars("body"), fontWeight: 600, mt: 0.25, ...wrapTextSx }}>
      {column}
      {extraCount > 0 ? (
        <AiaText
          component="span"
          sx={{
            ...textStyleCssVars("caption"),
            color: "#64748b",
            fontWeight: 500,
            ml: 0.5,
          }}
        >
          +{extraCount} {extraCount === 1 ? "other" : "others"}
        </AiaText>
      ) : null}
    </AiaText>
  );
}

const closeButtonSx = {
  minWidth: 28,
  width: 28,
  height: 28,
  p: 0,
  color: "#94a3b8",
  border: "none",
  backgroundColor: "transparent",
  boxShadow: "none",
  "&:hover": {
    color: "#64748b",
    backgroundColor: "color-mix(in srgb, var(--aia-button-color) 6%, transparent)",
  },
} as const;

const iconButtonSx = {
  minWidth: 32,
  width: 32,
  height: 32,
  p: 0,
  boxShadow: "none",
} as const;

const wrapTextSx = {
  display: "block",
  overflowWrap: "anywhere",
  wordBreak: "break-word",
  whiteSpace: "normal",
} as const;

const tableColumnBlockSx = {
  minWidth: 0,
  width: "100%",
  textAlign: "left" as const,
  bgcolor: "#f8fafc",
  border: "1px solid #eef2f7",
  borderRadius: "8px",
  px: 1.25,
  py: 0.85,
} as const;

export function JoinDefinitionsModal({
  isOpen,
  onClose,
  joins,
  tables,
  onCreateJoin,
  onEditJoin,
  onDeleteJoin,
}: JoinDefinitionsModalProps) {
  const [selectedJoinType, setSelectedJoinType] = useState<JoinType | "ALL">("ALL");

  const filteredJoins = useMemo(() => {
    if (selectedJoinType === "ALL") return joins;
    return joins.filter((join) => (join.joinType ?? "INNER") === selectedJoinType);
  }, [joins, selectedJoinType]);

  if (!isOpen) return null;

  const subtitle =
    joins.length === 1
      ? "1 join configured across source tables"
      : `${joins.length} joins configured across source tables`;
  const totalLabel = joins.length === 1 ? "1 join total" : `${joins.length} joins total`;

  return (
    <div className="join-definitions-overlay">
      <div className="join-definitions-modal">
        <AiaBox sx={{ px: 3, pt: 2.5, pb: 2, borderBottom: "1px solid #f1f5f9" }}>
          <AiaBox sx={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 2 }}>
            <AiaBox
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1.25,
                minWidth: 0,
                flex: 1,
                justifyContent: "flex-start",
              }}
            >
              <AiaBox
                sx={{
                  width: 36,
                  height: 36,
                  borderRadius: "50%",
                  bgcolor: "#2563eb",
                  color: "#fff",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <AllInclusiveIcon sx={{ fontSize: 20 }} />
              </AiaBox>
              <AiaBox sx={{ minWidth: 0, textAlign: "left" }}>
                <AiaText sx={{ ...textStyleCssVars("cardTitle"), letterSpacing: "-0.01em" }}>
                  Join Definitions
                </AiaText>
                <AiaText sx={{ ...textStyleCssVars("secondaryText"), display: "block", mt: 0.25 }}>
                  {subtitle}
                </AiaText>
              </AiaBox>
            </AiaBox>
            <AiaButton variant="text" size="small" onClick={onClose} sx={closeButtonSx} aria-label="Close">
              ✕
            </AiaButton>
          </AiaBox>
        </AiaBox>

        <AiaBox
          sx={{
            px: 3,
            py: 1.5,
            bgcolor: "#f8fafc",
            borderBottom: "1px solid #eef2f7",
            display: "flex",
            alignItems: "center",
            gap: 1.25,
            flexWrap: "wrap",
          }}
        >
          <AiaText
            sx={{
              ...textStyleCssVars("caption"),
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: "#64748b",
              mr: 0.5,
            }}
          >
            Join types:
          </AiaText>
          <AiaButton
            size="small"
            variant={selectedJoinType === "ALL" ? "contained" : "outlined"}
            onClick={() => setSelectedJoinType("ALL")}
            sx={{ minWidth: 0 }}
            {...(selectedJoinType === "ALL"
              ? {
                  customBackgroundColor: "#334155",
                  customColor: "#ffffff",
                  customBorderColor: "#334155",
                }
              : {
                  customBorderColor: "#cbd5e1",
                  customColor: "#475569",
                })}
          >
            ALL
          </AiaButton>
          {JOIN_TYPE_OPTIONS.map((joinType) => {
            const palette = JOIN_TYPE_COLORS[joinType];
            const active = selectedJoinType === joinType;
            return (
              <AiaButton
                key={joinType}
                size="small"
                variant={active ? "contained" : "outlined"}
                onClick={() => setSelectedJoinType(joinType)}
                sx={{ minWidth: 0 }}
                {...(active
                  ? {
                      customBackgroundColor: palette.bg,
                      customColor: palette.fg,
                      customBorderColor: palette.bg,
                    }
                  : {
                      customBackgroundColor: `color-mix(in srgb, ${palette.bg} 12%, #ffffff)`,
                      customColor: palette.bg,
                      customBorderColor: `color-mix(in srgb, ${palette.bg} 30%, #ffffff)`,
                    })}
              >
                {joinType} JOIN
              </AiaButton>
            );
          })}
        </AiaBox>

        <AiaBox sx={{ px: 3, py: 2.5, minHeight: 220, maxHeight: "min(52vh, 420px)", overflowY: "auto" }}>
          {filteredJoins.length === 0 ? (
            <AiaBox sx={{ py: 6, textAlign: "center" }}>
              <AiaText sx={{ ...textStyleCssVars("secondaryText") }}>
                {joins.length === 0
                  ? "No joins configured yet. Click Create Join to add one."
                  : "No joins match the selected join type."}
              </AiaText>
            </AiaBox>
          ) : (
            <AiaBox sx={{ display: "flex", flexDirection: "column", gap: 1.25 }}>
              {filteredJoins.map((join, index) => {
                const joinType = (join.joinType ?? "INNER") as JoinType;
                const palette = JOIN_TYPE_COLORS[joinType];
                const leftTable = tables.find((table) => table.id === join.leftTableId);
                const rightTable = tables.find((table) => table.id === join.rightTableId);
                return (
                  <AiaBox
                    key={join.id ?? `${join.leftTableId}-${join.rightTableId}-${index}`}
                    sx={{
                      display: "grid",
                      gridTemplateColumns: "28px minmax(0, 1fr) auto minmax(0, 1fr) auto",
                      alignItems: "center",
                      columnGap: 2,
                      rowGap: 1.5,
                      pl: 1.5,
                      pr: 2,
                      py: 1.25,
                      border: "1px solid #e5e7eb",
                      borderRadius: "12px",
                      bgcolor: "#fff",
                      cursor: "pointer",
                      "&:hover": { borderColor: "#cbd5e1", bgcolor: "#f8fafc" },
                    }}
                    onClick={() => onEditJoin(join)}
                  >
                    <AiaBox
                      sx={{
                        width: 24,
                        height: 24,
                        borderRadius: "50%",
                        border: "1px solid #e2e8f0",
                        color: "#475569",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 12,
                        fontWeight: 600,
                      }}
                    >
                      {index + 1}
                    </AiaBox>
                    <AiaBox sx={tableColumnBlockSx}>
                      <AiaText sx={{ ...textStyleCssVars("caption"), color: "#64748b", ...wrapTextSx }}>
                        {tableDisplayName(leftTable)}
                      </AiaText>
                      <ColumnDisplayText join={join} side="left" />
                    </AiaBox>
                    <AiaBox sx={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 1.25, flexShrink: 0, px: 0.5 }}>
                      <AiaBox
                        sx={{
                          px: 1.25,
                          py: 0.35,
                          borderRadius: 999,
                          bgcolor: palette.bg,
                          color: palette.fg,
                          fontSize: 11,
                          fontWeight: 700,
                          letterSpacing: "0.04em",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {joinType} JOIN
                      </AiaBox>
                      <AiaBox sx={{ width: 42, height: 2, bgcolor: "#2563eb", position: "relative" }}>
                        <AiaBox
                          sx={{
                            position: "absolute",
                            right: -1,
                            top: "50%",
                            width: 0,
                            height: 0,
                            borderTop: "4px solid transparent",
                            borderBottom: "4px solid transparent",
                            borderLeft: "6px solid #2563eb",
                            transform: "translateY(-50%)",
                          }}
                        />
                      </AiaBox>
                    </AiaBox>
                    <AiaBox sx={tableColumnBlockSx}>
                      <AiaText sx={{ ...textStyleCssVars("caption"), color: "#64748b", ...wrapTextSx }}>
                        {tableDisplayName(rightTable)}
                      </AiaText>
                      <ColumnDisplayText join={join} side="right" />
                    </AiaBox>
                    <AiaBox
                      sx={{ display: "flex", alignItems: "center", gap: 0.75, flexShrink: 0, ml: 1.5 }}
                      onClick={(event) => event.stopPropagation()}
                    >
                      <AiaButton
                        variant="outlined"
                        size="small"
                        onClick={() => onEditJoin(join)}
                        sx={iconButtonSx}
                        customBorderColor="#cbd5e1"
                        customColor="#475569"
                        aria-label="Edit join"
                      >
                        <EditOutlinedIcon sx={{ fontSize: 16 }} />
                      </AiaButton>
                      <AiaButton
                        variant="outlined"
                        size="small"
                        onClick={() => join.id && onDeleteJoin(join.id)}
                        sx={iconButtonSx}
                        customBorderColor="var(--aia-state-error-color, #dc2626)"
                        customColor="var(--aia-state-error-color, #dc2626)"
                        aria-label="Delete join"
                      >
                        <DeleteOutlinedIcon sx={{ fontSize: 16 }} />
                      </AiaButton>
                    </AiaBox>
                  </AiaBox>
                );
              })}
            </AiaBox>
          )}
        </AiaBox>

        <AiaBox
          sx={{
            px: 3,
            py: 2,
            borderTop: "1px solid #f1f5f9",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 2,
          }}
        >
          <AiaText sx={{ ...textStyleCssVars("secondaryText") }}>{totalLabel}</AiaText>
          <AiaButton
            variant="contained"
            size="large"
            startIcon={<AddIcon sx={{ fontSize: 18 }} />}
            onClick={onCreateJoin}
            customBackgroundColor="var(--aia-primary-bg-color)"
            customColor="var(--aia-primary-bg-text-color)"
            customBorderColor="var(--aia-primary-bg-color)"
            customHoverBackgroundColor="var(--aia-primary-bg-hover-color)"
          >
            Create Join
          </AiaButton>
        </AiaBox>
      </div>
    </div>
  );
}
