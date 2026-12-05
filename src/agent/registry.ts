import type { AgentTool, ApprovalHandler, ModuleExports, ToolName } from "./contract";
import type { ApprovalTask } from "@/lib/types/core";
import { content } from "./tools/content";
import { publishing } from "./tools/publishing";
import { ads } from "./tools/ads";
import { crm } from "./tools/crm";
import { intel } from "./tools/intel";
import { seo } from "./tools/seo";
import { reports } from "./tools/reports";

const MODULES: ModuleExports[] = [content, publishing, ads, crm, intel, seo, reports];

export function allTools(): AgentTool[] {
  return MODULES.flatMap((m) => m.tools);
}

export function getTool(name: ToolName): AgentTool | undefined {
  return allTools().find((t) => t.name === name);
}

export function getApprovalHandler(type: ApprovalTask["type"]): ApprovalHandler | undefined {
  for (const m of MODULES) {
    const h = m.approvalHandlers[type];
    if (h) return h;
  }
  return undefined;
}
