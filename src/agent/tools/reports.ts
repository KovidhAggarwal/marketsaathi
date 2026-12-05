import type { ModuleExports } from "../contract";

// MODULE: reports. Owned by the "reports" session (see docs/ARCHITECTURE.md).
// Implement this module's tools from TOOL in ../contract.ts and the
// approval handlers for the task types TASK_OWNER assigns to "reports".

export const reports: ModuleExports = {
  tools: [],
  approvalHandlers: {},
};
