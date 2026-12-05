import type { ModuleExports } from "../contract";

// MODULE: publishing. Owned by the "publishing" session (see docs/ARCHITECTURE.md).
// Implement this module's tools from TOOL in ../contract.ts and the
// approval handlers for the task types TASK_OWNER assigns to "publishing".

export const publishing: ModuleExports = {
  tools: [],
  approvalHandlers: {},
};
