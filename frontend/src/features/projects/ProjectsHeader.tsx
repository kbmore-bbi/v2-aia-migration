"use client";
import { AiaBox, AiaButton } from '@/components/ui';
import { AiaText } from '@/components/ui/aia-text';

import { AddRoundedIcon } from "@/utils/icons";
import { CAPTION_SX, SECTION_TITLE_SX, SECONDARY_TEXT_SX } from '@/config/typography-tokens';

type ProjectsHeaderProps = {
  projectCount: number;
  totalMappings: number;
  onNewProject: () => void;
};

export default function ProjectsHeader({
  projectCount,
  totalMappings,
  onNewProject,
}: ProjectsHeaderProps) {
  return (
    <AiaBox
      sx={{
        display: "flex",
        flexDirection: { xs: "column", lg: "row" },
        alignItems: { xs: "flex-start", lg: "flex-start" },
        justifyContent: "space-between",
        gap: 2,
      }}
    >
      <AiaBox>
        <AiaText sx={{ ...SECTION_TITLE_SX, letterSpacing: "-0.02em" }}>
          Projects
        </AiaText>
        <AiaText sx={{ ...SECONDARY_TEXT_SX, mt: 0.75 }}>
          {projectCount} project folders · {totalMappings} total mappings
        </AiaText>
      </AiaBox>

      <AiaBox
        sx={{
          display: "flex",
          flexDirection: { xs: "column", sm: "row" },
          alignItems: { xs: "flex-start", sm: "center" },
          gap: 1.5,
        }}
      >
        <AiaText sx={{ ...CAPTION_SX, whiteSpace: "nowrap" }}>
          Click a project to explore its mappings
        </AiaText>
        <AiaButton
          variant="contained"
          startIcon={<AddRoundedIcon sx={{ fontSize: 16, color: "#FFFFFF" }} />}
          onClick={onNewProject}
          sx={{
            textTransform: "none",
            borderRadius: "10px",
            bgcolor: "#111827",
            color: "#FFFFFF",
            border: "1px solid #111827",
            fontWeight: 700,
            fontSize: 13,
            px: 1.75,
            py: 0.85,
            boxShadow: "none",
            whiteSpace: "nowrap",
            "&:hover": {
              bgcolor: "#1F2937",
              borderColor: "#1F2937",
              boxShadow: "none",
            },
          }}
        >
          New Project
        </AiaButton>
      </AiaBox>
    </AiaBox>
  );
}
