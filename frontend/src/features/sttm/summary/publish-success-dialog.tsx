"use client";

import { AiaBox, AiaButton } from "@/components/ui";
import { AiaText } from "@/components/ui/aia-text";
import { textStyleCssVars } from "@/config/typography-tokens";
import { CheckCircleRoundedIcon } from "@/utils/icons";

type PublishSuccessDialogProps = {
  open: boolean;
  mappingName: string;
  onConfirm: () => void;
};

/**
 * Shown after Publish Mapping succeeds. Only the OK button closes it (backdrop clicks do
 * nothing); OK continues to the Mappings list.
 */
export default function PublishSuccessDialog({
  open,
  mappingName,
  onConfirm,
}: PublishSuccessDialogProps) {
  if (!open) return null;

  return (
    <AiaBox
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="publish-success-title"
      aria-describedby="publish-success-message"
      sx={{
        position: "fixed",
        inset: 0,
        zIndex: 1500,
        px: 2,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(15, 23, 42, 0.42)",
        backdropFilter: "blur(4px)",
      }}
    >
      <AiaBox
        sx={{
          width: "100%",
          maxWidth: 440,
          borderRadius: "16px",
          border: "1px solid rgba(15, 23, 42, 0.08)",
          boxShadow: "0 30px 60px rgba(15, 23, 42, 0.18)",
          backgroundColor: "#FFFFFF",
          overflow: "hidden",
        }}
      >
        <AiaBox sx={{ px: 2.5, pt: 2.25, pb: 1, display: "flex", alignItems: "center", gap: 1 }}>
          <CheckCircleRoundedIcon sx={{ fontSize: 24, color: "#16A34A", flexShrink: 0 }} />
          <AiaText
            id="publish-success-title"
            sx={{ ...textStyleCssVars("cardTitle"), letterSpacing: "-0.01em" }}
          >
            Mapping published
          </AiaText>
        </AiaBox>
        <AiaBox sx={{ px: 2.5, pb: 2.25 }}>
          <AiaText
            id="publish-success-message"
            sx={{ fontSize: 14, color: "var(--aia-text-color)", lineHeight: 1.6, overflowWrap: "anywhere" }}
          >
            <AiaText component="span" sx={{ fontWeight: 700, fontSize: "inherit" }}>
              {mappingName}
            </AiaText>{" "}
            was published successfully. Select OK to go to Mappings.
          </AiaText>
        </AiaBox>
        <AiaBox
          sx={{
            px: 2.5,
            py: 2,
            borderTop: "1px solid #EEF2F7",
            display: "flex",
            justifyContent: "flex-end",
          }}
        >
          <AiaButton
            variant="contained"
            color="primary"
            autoFocus
            onClick={onConfirm}
            sx={{
              minWidth: 96,
              height: 38,
              borderRadius: "10px",
              fontSize: 14,
              fontWeight: 700,
              textTransform: "none",
            }}
          >
            OK
          </AiaButton>
        </AiaBox>
      </AiaBox>
    </AiaBox>
  );
}
