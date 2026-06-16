"use client";
import { AiaBox, AiaPaper } from '@/components/ui';
import { AiaText } from '@/components/ui/aia-text';

import { EditNoteRoundedIcon } from '@/utils/icons';

import { MOCK_RECENT_MAPPINGS } from "@/data/mock/dashboard";
import { CAPTION_SX, SECONDARY_TEXT_SX } from '@/config/typography-tokens';

const mappings = MOCK_RECENT_MAPPINGS;

export default function RecentMappingsPanel() {
  return (
    <AiaPaper
      elevation={0}
      className="rounded-2xl border border-[#EEF2F7] bg-white p-5"
    >
      <AiaText sx={{ ...CAPTION_SX, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.08em" }}>
        Recent Mappings
      </AiaText>

      <AiaBox className="mt-4 flex flex-col">
        {mappings.map((item, index) => (
          <AiaBox
            key={item.id}
            className={`flex items-start gap-3 py-3 ${
              index < mappings.length - 1 ? "border-b border-[#F1F5F9]" : ""
            }`}
          >
            <AiaBox className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center text-[#374151]">
              <EditNoteRoundedIcon sx={{ fontSize: 22 }} />
            </AiaBox>

            <AiaBox className="min-w-0">
              <AiaText sx={{ ...SECONDARY_TEXT_SX, fontWeight: 600, color: "#111827" }}>
                {item.title}
              </AiaText>
              <AiaText sx={{ ...CAPTION_SX, mt: 0.5 }}>
                Created on {item.createdOn}
              </AiaText>
            </AiaBox>
          </AiaBox>
        ))}
      </AiaBox>
    </AiaPaper>
  );
}
