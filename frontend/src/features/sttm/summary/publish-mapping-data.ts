export type PublishProjectItem = {
  id: string;
  name: string;
  mappingCount: number;
  folderColor: string;
  folderBg: string;
};

export type PublishSaveTab = "existing" | "new" | "none";

/**
 * Default empty list. Callers should pass projects from `projectService`
 * (which goes through the HTTP mock gateway when enabled).
 * Do not import fixtures from `@/data/mock` here.
 */
export const PUBLISH_PROJECT_OPTIONS: PublishProjectItem[] = [];
