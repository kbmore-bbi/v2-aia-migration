import type { TourDefinition } from "../types/tour.types";
import { TOUR_TARGETS, tourSelector } from "../constants/tour-targets";

export const sttmSqlPreviewTour: TourDefinition = {
  id: "sttm-sql-preview",
  label: "STTM — SQL Preview",
  description: "View, edit, validate, and copy the generated SQL from current mappings.",
  routes: ["/sttm/builder/new/mapping", "/sttm/builder/new/summary"],
  steps: [
    ...([
      ['sttm-edit-sql', 'Edit SQL', 'Modify the generated query, then compile, validate and synchronize it before continuing.', TOUR_TARGETS.sttmEditSql],
      ['sttm-compile-validate', 'Compile & Validate', 'Validate the current mappings and query with Snowflake. Review any errors before previewing.', TOUR_TARGETS.sttmCompileValidate],
      ['sttm-optimize-sql', 'Optimize SQL', 'Request an optimization suggestion. Review and approve any proposed change before using it.', TOUR_TARGETS.sttmOptimizeSql],
      ['sttm-run-preview', 'Run Preview', 'Preview the validated extraction query without loading the target table.', TOUR_TARGETS.sttmRunPreview],
    ] as const).map(([id, title, body, target]) => ({id, title, body, target: tourSelector(target), placement: 'bottom' as const, route: '/sttm/builder/new/mapping'})),
    {
      id: "sttm-sql-preview-intro",
      screen: "SQL Preview tab",
      title: "SQL Preview Tab",
      body: "The SQL Preview tab shows the complete SQL generated from the current mapping configuration. This query is built in real time from the source-to-target mappings, joins, filters, and transformation rules defined by the user.",
      target: tourSelector(TOUR_TARGETS.sttmSqlPreviewPanel),
      placement: "top",
    },
    {
      id: "sttm-copy-sql",
      screen: "SQL Preview tab",
      title: "Copy SQL",
      body: "Copies the entire generated SQL statement to the clipboard. Useful for pasting into an external SQL editor or documentation.",
      target: tourSelector(TOUR_TARGETS.sttmCopySql),
      placement: "bottom",
    },
  ],
};
