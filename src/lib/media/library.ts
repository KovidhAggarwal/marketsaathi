import type { AutopilotState } from "@/lib/types/autopilot";
import type { MediaAsset, UploadMediaPayload } from "@/lib/types/content";
import type { ApprovalTask } from "@/lib/types/core";

// Read helpers over the content slice (pure; safe to use in pages, routes and tools).

export function findMedia(state: AutopilotState, id: string): MediaAsset | undefined {
  return state.content.media.find((m) => m.id === id);
}

export function uploadsForTask(state: AutopilotState, taskId: string) {
  const all = state.content.media.filter((m) => m.taskId === taskId);
  return {
    photos: all.filter((m) => m.kind === "photo"),
    clips: all.filter((m) => m.kind === "clip"),
  };
}

export function isUploadTask(t: ApprovalTask): t is ApprovalTask & { payload: UploadMediaPayload } {
  return t.type === "upload_media" && Array.isArray((t.payload as Partial<UploadMediaPayload>).shots);
}

export function pendingUploadTasks(state: AutopilotState) {
  return state.core.tasks.filter((t) => t.status === "pending" && isUploadTask(t)) as (ApprovalTask & {
    payload: UploadMediaPayload;
  })[];
}

/** Outputs the agent made (newest first). */
export function outputs(state: AutopilotState) {
  return state.content.media.filter((m) => m.kind === "image_out" || m.kind === "reel_out");
}

export function uploads(state: AutopilotState) {
  return state.content.media.filter((m) => m.kind === "photo" || m.kind === "clip");
}
