import type { ModuleExports } from "../contract";

// MODULE: content. Owned by the "content" session (see docs/ARCHITECTURE.md).
// Implement this module's tools from TOOL in ../contract.ts and the
// approval handlers for the task types TASK_OWNER assigns to "content".

export const content: ModuleExports = {
  tools: [],
  approvalHandlers: {},
};
