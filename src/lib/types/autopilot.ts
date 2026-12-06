import { defaultCoreSlice, type CoreSlice } from "./core";
import { defaultContentSlice, type ContentSlice } from "./content";
import { defaultPublishingSlice, type PublishingSlice } from "./publishing";
import { defaultCrmSlice, type CrmSlice } from "./crm";
import { defaultIntelSlice, type IntelSlice } from "./intel";

/** Everything the agent knows and does for one customer. One slice per module. */
export type AutopilotState = {
  core: CoreSlice;
  content: ContentSlice;
  publishing: PublishingSlice;
  crm: CrmSlice;
  intel: IntelSlice;
};

export function defaultAutopilotState(): AutopilotState {
  return {
    core: defaultCoreSlice(),
    content: defaultContentSlice(),
    publishing: defaultPublishingSlice(),
    crm: defaultCrmSlice(),
    intel: defaultIntelSlice(),
  };
}

/** Fills in any slices/fields added after a user's state was first saved. */
export function hydrateAutopilotState(saved: Partial<AutopilotState> | undefined): AutopilotState {
  const d = defaultAutopilotState();
  if (!saved) return d;
  return {
    core: { ...d.core, ...saved.core, settings: { ...d.core.settings, ...saved.core?.settings } },
    content: { ...d.content, ...saved.content },
    publishing: { ...d.publishing, ...saved.publishing },
    crm: { ...d.crm, ...saved.crm },
    intel: { ...d.intel, ...saved.intel, watch: { ...d.intel.watch, ...saved.intel?.watch } },
  };
}
