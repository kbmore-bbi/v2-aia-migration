"use client";
import { AiaAvatar, AiaBox, AiaButton, AiaIconButton, AiaMenu, AiaMenuItem, AiaSwitch, AiaTooltip } from '@/components/ui';
import { AiaText } from '@/components/ui/aia-text';
import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import {
  DarkModeRoundedIcon,
  KeyboardArrowDownRoundedIcon,
  LightModeRoundedIcon,
  SettingsOutlinedIcon,
} from '@/utils/icons';

import { useThemeMode } from "@/app/Providers";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { authService } from "@/services/authService";
import type { UserSession } from "@/types/user";
import { CLIENT_CONFIG as config } from "@/config/client.config";
import { SUBTITLE_SX } from "@/config/typography-tokens";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { resolveBuilderSelectionState } from "@/features/sttm/shared/sttm-selection-utils";
import BuilderContentHeader from "@/features/sttm/layout/builder-content-header";
import PublishMappingModal from "@/features/sttm/summary/publish-mapping-modal";
import { buildSummaryMetrics } from "@/features/sttm/summary/summary-utils";
import {
  evaluateAssistantSignals,
  updateAssistantPreferences as updateAssistantPreferencesThunk,
} from "@/features/sttm/store/sttm-builder-slice";
import { TOUR_TARGETS } from "@/features/tour/constants/tour-targets";
import { useTour } from "@/features/tour/engine";

type AppHeaderProps = {
  userName?: string;
  role?: string;
};

export default function AppHeader({
  userName = "Shane Watson",
  role = "Publisher",
}: AppHeaderProps) {
  const { mode, toggleMode } = useThemeMode();
  const [session, setSession] = useState<UserSession | null>(null);
  const [menuAnchorEl, setMenuAnchorEl] = useState<HTMLElement | null>(null);
  const [settingsAnchorEl, setSettingsAnchorEl] = useState<HTMLElement | null>(null);
  const [isPublishModalOpen, setIsPublishModalOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const tour = useTour();
  const {
    sources,
    targets,
    mappings,
    derivedSources,
    relationships,
    sourceDatabases,
    targetDatabases,
    assistantPreferences,
  } = useAppSelector((state) => state.sttmBuilder);
  const { resolvedSourceTables, selectedTargetTable, canProceedToMapping } =
    resolveBuilderSelectionState({
      sourceDatabases,
      targetDatabases,
      sources,
      targets,
      derivedSources,
    });

  useEffect(() => {
    let cancelled = false;

    authService
      .getSession()
      .then((response) => {
        if (!cancelled) {
          setSession(response);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSession(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const resolvedUserName = session?.display_name?.trim() || session?.email || userName;
  const resolvedRole = session?.app_persona
    ? `${session.app_persona.charAt(0)}${session.app_persona.slice(1).toLowerCase()}`
    : role;

  const initials = resolvedUserName
    .split(" ")
    .map((item) => item[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const isMappingPage = pathname === "/sttm/builder/new/mapping";
  const isSummaryPage = pathname === "/sttm/builder/new/summary";
  const currentAssistantPage: "builder" | "mapping" | "summary" = isSummaryPage
    ? "summary"
    : isMappingPage
      ? "mapping"
      : "builder";
  const currentAssistantSurface: "SOURCE_SELECTION" | "MAPPING" =
    currentAssistantPage === "mapping" ? "MAPPING" : "SOURCE_SELECTION";
  const isSttmBuilderHeader =
    pathname === "/sttm/builder/new" || isMappingPage || isSummaryPage;
  const currentStep: 1 | 2 | 3 = isSummaryPage ? 3 : isMappingPage ? 2 : 1;
  const sourceTableCount =
    resolvedSourceTables.length +
    derivedSources.filter((source) => source.isSelected).length;
  const joinCount = relationships.filter(
    (join) => join.leftTableId && join.rightTableId && join.conditions?.length,
  ).length;
  const tableCount = sourceTableCount + (selectedTargetTable ? 1 : 0);
  const mappedCount = mappings.filter((mapping) => mapping.status === "MAPPED").length;
  const publishMetrics = useMemo(
    () =>
      buildSummaryMetrics({
        mappings,
        sources: resolvedSourceTables,
        joinCount,
      }),
    [joinCount, mappings, resolvedSourceTables],
  );
  const defaultMappingName =
    selectedTargetTable?.tableName?.toUpperCase() ?? "FACT_SALES_UNIFIED";
  const requestProceedToMapping = () => {
    if (!canProceedToMapping || isMappingPage || isSummaryPage) {
      return;
    }
    window.dispatchEvent(new CustomEvent("sttm:proceed-to-mapping"));
  };

  const menuOpen = Boolean(menuAnchorEl);
  const settingsOpen = Boolean(settingsAnchorEl);

  return (
    <AiaBox
      className="flex w-full shrink-0 items-center justify-between px-5"
      sx={{
        height: "var(--aia-header-height)",
        minHeight: "var(--aia-header-height)",
        backgroundColor: "var(--aia-header-bgColor)",
        borderBottom: "1px solid var(--aia-border-color)",
        color: "var(--color-header-text)",
      }}
    >
      <AiaBox className="flex shrink-0 items-center gap-3">
        <AiaBox className="flex h-15 w-15 items-center justify-center overflow-hidden rounded-sm ">
          <Link href="/home">
            <Image
              src={config.branding.logo.light}
              alt="STTM Builder Logo"
              width={50}
              height={50}
              className="object-contain"
            />
          </Link>
        </AiaBox>

        <AiaText
          sx={{
            ...SUBTITLE_SX,
            color: "inherit",
            display: "flex",
            alignItems: "center",
          }}
        >
          AIA Migration Workbench
        </AiaText>
      </AiaBox>

      {isSttmBuilderHeader ? (
        <AiaBox sx={{ mx: 4, flex: 1, minWidth: 0 }}>
          <BuilderContentHeader
            embedded
            currentStep={currentStep}
            sourceTableCount={sourceTableCount}
            joinCount={joinCount}
            tableCount={tableCount}
            mappingCount={mappedCount}
            onNext={() => {
              if (currentStep === 1) {
                requestProceedToMapping();
                return;
              }
              if (currentStep === 2) {
                router.push("/sttm/builder/new/summary");
              }
            }}
            onPublish={() => setIsPublishModalOpen(true)}
            onStepChange={(step) => {
              if (step === 1) {
                router.push("/sttm/builder/new");
                return;
              }
              if (step === 2) {
                if (isMappingPage) {
                  return;
                }
                if (isSummaryPage) {
                  router.push("/sttm/builder/new/mapping");
                  return;
                }
                requestProceedToMapping();
                return;
              }
              if (!canProceedToMapping) {
                return;
              }
              router.push("/sttm/builder/new/summary");
            }}
            nextDisabled={currentStep === 1 ? !canProceedToMapping : false}
          />
        </AiaBox>
      ) : null}

      <AiaBox className="flex shrink-0 items-center gap-3">
        <AiaTooltip title={mode === "light" ? "Switch to dark mode" : "Switch to light mode"}>
          <AiaIconButton
            onClick={toggleMode}
            aria-label="Toggle light and dark theme"
            sx={{
              width: 32,
              height: 32,
              borderRadius: "4px",
              color: "inherit",
              border: "1px solid rgba(255,255,255,0.28)",
              "&:hover": {
                backgroundColor: "rgba(255,255,255,0.08)",
              },
            }}
          >
            {mode === "light" ? (
              <DarkModeRoundedIcon sx={{ fontSize: 18 }} />
            ) : (
              <LightModeRoundedIcon sx={{ fontSize: 18 }} />
            )}
          </AiaIconButton>
        </AiaTooltip>

        <AiaTooltip title="Assistant settings">
          <AiaIconButton
            onClick={(event) => setSettingsAnchorEl(event.currentTarget)}
            aria-label="Open assistant settings"
            sx={{
              width: 32,
              height: 32,
              borderRadius: "4px",
              color: "inherit",
              border: "1px solid rgba(255,255,255,0.28)",
              "&:hover": {
                backgroundColor: "rgba(255,255,255,0.08)",
              },
            }}
          >
            <SettingsOutlinedIcon sx={{ fontSize: 18 }} />
          </AiaIconButton>
        </AiaTooltip>

        <AiaButton
          variant="contained"
          size="small"
          onClick={() => tour.startTourForPath(pathname)}
          aria-label="Start tour guide"
          sx={{
            textTransform: "none",
            fontWeight: 700,
            fontSize: 13,
            borderRadius: "10px",
            px: 1.5,
            py: 0.6,
            minHeight: 34,
            flexShrink: 0,
            backgroundColor: "var(--aia-primary-bg-color)",
            color: "var(--aia-primary-bg-text-color)",
            boxShadow: "none",
            "&:hover": {
              backgroundColor: "var(--aia-primary-bg-hover-color)",
            },
          }}
        >
          Tour Guide
        </AiaButton>

        <AiaBox
          role="button"
          onClick={(event) => setMenuAnchorEl(event.currentTarget)}
          data-tour={TOUR_TARGETS.userProfile}
          sx={{ display: "flex", alignItems: "center", gap: 1.25, cursor: "pointer" }}
        >
          <AiaAvatar
            sx={{
              width: 28,
              height: 28,
              bgcolor: "var(--aia-avatar-bg)",
              color: "var(--aia-avatar-textColor)",
              fontSize: 12,
              fontWeight: 700,
            }}
          >
            {initials}
          </AiaAvatar>

          <AiaBox className="leading-tight">
            <AiaText
              className="text-[12px] font-semibold"
              sx={{ fontFamily: "var(--font-body)" }}
            >
              {resolvedUserName}
            </AiaText>
            <AiaText
              className="text-[11px]/70"
              sx={{ fontFamily: "var(--font-body)" }}
            >
              {resolvedRole}
            </AiaText>
          </AiaBox>

          <KeyboardArrowDownRoundedIcon sx={{ fontSize: 18, color: "currentColor" }} />
        </AiaBox>

        {/* No dropdown list by design: this button is context-aware per page. */}

        <AiaMenu
          anchorEl={settingsAnchorEl}
          open={settingsOpen}
          onClose={() => setSettingsAnchorEl(null)}
          anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
          transformOrigin={{ vertical: "top", horizontal: "right" }}
        >
          <AiaBox sx={{ px: 2, pt: 1.5, pb: 1, minWidth: 320 }}>
            <AiaText sx={{ fontSize: 13, fontWeight: 800, color: "#0f172a" }}>
              AI assistant settings
            </AiaText>
            <AiaText sx={{ fontSize: 12, color: "#64748b", mt: 0.35 }}>
              Control whether live business feedback and recommendations appear while you work.
            </AiaText>
          </AiaBox>
          <AiaMenuItem disableRipple sx={{ minWidth: 320, alignItems: "stretch", py: 1.25 }}>
            <AiaBox sx={{ display: "flex", width: "100%", alignItems: "center", gap: 2 }}>
              <AiaBox sx={{ flex: 1, minWidth: 0 }}>
                <AiaText sx={{ fontSize: 13, fontWeight: 700 }}>Live feedback</AiaText>
                <AiaText sx={{ fontSize: 12, color: "#64748b", lineHeight: 1.45 }}>
                  Ask business questions from table, join, and derived-source activity.
                </AiaText>
              </AiaBox>
              <AiaBox sx={{ display: "flex", alignItems: "center", minHeight: 40 }}>
                <AiaSwitch
                  checked={assistantPreferences.feedback_enabled}
                  onChange={(event) =>
                    dispatch(
                      updateAssistantPreferencesThunk({
                        ...assistantPreferences,
                        feedback_enabled: event.target.checked,
                      }),
                    ).then(() => {
                      dispatch(
                        evaluateAssistantSignals({
                          page: currentAssistantPage,
                          surface: currentAssistantSurface,
                          activityType: "settings_changed",
                        }),
                      );
                    })
                  }
                />
              </AiaBox>
            </AiaBox>
          </AiaMenuItem>
          <AiaMenuItem disableRipple sx={{ minWidth: 320, alignItems: "stretch", py: 1.25 }}>
            <AiaBox sx={{ display: "flex", width: "100%", alignItems: "center", gap: 2 }}>
              <AiaBox sx={{ flex: 1, minWidth: 0 }}>
                <AiaText sx={{ fontSize: 13, fontWeight: 700 }}>Live recommendations</AiaText>
                <AiaText sx={{ fontSize: 12, color: "#64748b", lineHeight: 1.45 }}>
                  Show proactive join, semantic, and mapping suggestions above the assistant.
                </AiaText>
              </AiaBox>
              <AiaBox sx={{ display: "flex", alignItems: "center", minHeight: 40 }}>
                <AiaSwitch
                  checked={assistantPreferences.recommendations_enabled}
                  onChange={(event) =>
                    dispatch(
                      updateAssistantPreferencesThunk({
                        ...assistantPreferences,
                        recommendations_enabled: event.target.checked,
                      }),
                    ).then(() => {
                      dispatch(
                        evaluateAssistantSignals({
                          page: currentAssistantPage,
                          surface: currentAssistantSurface,
                          activityType: "settings_changed",
                        }),
                      );
                    })
                  }
                />
              </AiaBox>
            </AiaBox>
          </AiaMenuItem>
        </AiaMenu>

        <AiaMenu
          anchorEl={menuAnchorEl}
          open={menuOpen}
          onClose={() => setMenuAnchorEl(null)}
          anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
          transformOrigin={{ vertical: "top", horizontal: "right" }}
        >
          <AiaMenuItem disableRipple>
            <AiaBox>
              <AiaText sx={{ fontSize: 13, fontWeight: 700 }}>{resolvedUserName}</AiaText>
              <AiaText sx={{ fontSize: 12, color: "#64748b" }}>{resolvedRole}</AiaText>
            </AiaBox>
          </AiaMenuItem>
        </AiaMenu>
      </AiaBox>

      <PublishMappingModal
        open={isPublishModalOpen && isSummaryPage}
        onClose={() => setIsPublishModalOpen(false)}
        defaultMappingName={defaultMappingName}
        metrics={publishMetrics}
        onPublish={(payload) => {
          console.log("Publish mapping", payload);
          setIsPublishModalOpen(false);
        }}
      />
    </AiaBox>
  );
}
