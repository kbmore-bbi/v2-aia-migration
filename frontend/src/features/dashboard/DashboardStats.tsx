"use client";
import { AiaBox } from '@/components/ui';

import StatCard from "./StatCard";
import {
  AccountTreeOutlinedIcon,
  AutorenewOutlinedIcon,
  CheckCircleOutlinedIcon,
  FolderOutlinedIcon,
} from "@/utils/icons";

import { MOCK_DASHBOARD_STATS } from "@/data/mock/dashboard";

const statIcons = [
  <FolderOutlinedIcon key="projects" sx={{ fontSize: 42 }} />,
  <AccountTreeOutlinedIcon key="mappings" sx={{ fontSize: 42 }} />,
  <AutorenewOutlinedIcon key="in-progress" sx={{ fontSize: 42 }} />,
  <CheckCircleOutlinedIcon key="published" sx={{ fontSize: 42 }} />,
];

const stats = MOCK_DASHBOARD_STATS.map((item, index) => ({
  ...item,
  icon: statIcons[index],
}));

export default function DashboardStats() {
  return (
    <AiaBox className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
      {stats.map((item) => (
        <StatCard
          key={item.label}
          icon={item.icon}
          label={item.label}
          value={item.value}
        />
      ))}
    </AiaBox>
  );
}
