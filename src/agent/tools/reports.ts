import { randomUUID } from "crypto";
import { z } from "zod";
import { TOOL, type AgentTool, type ModuleExports } from "../contract";
import { logActivity } from "@/lib/store/core";
import type { WeeklyReport } from "@/lib/types/intel";
import { growStats } from "@/lib/seo/profile";
import { buildReportData, liveNarrative, mockNarrative, type Narrative } from "@/lib/seo/report";
import { istWeekday, weekBounds } from "@/lib/seo/time";

// MODULE: reports. One plain-language weekly report every Sunday (IST, on the agent clock).

const MAX_REPORTS = 52;

const Input = z.object({ force: z.boolean().optional() }).passthrough();

const weeklyReport: AgentTool<typeof Input> = {
  name: TOOL.weeklyReport,
  module: "reports",
  description:
    "Every Sunday: make the weekly report (reach, messages, orders and revenue, ad spend vs limits, Google views, reviews) with wins, learnings and next week's plan, and send it to the owner. Runs once per week; does nothing on other days unless force=true.",
  input: Input,
  async run(ctx, input) {
    const { weekStart } = weekBounds(ctx.now);
    if (!input.force && istWeekday(ctx.now) !== 0) {
      return { ok: true, summary: "Weekly report goes out on Sunday; nothing to do today.", data: { skipped: "not_sunday" } };
    }
    if (ctx.state.intel.reports.some((r) => r.weekStart === weekStart)) {
      return { ok: true, summary: "This week's report was already sent.", data: { skipped: "already_sent" } };
    }

    // Bring simulated Google numbers up to date, then work on a fresh copy.
    const state = await ctx.update((s) => {
      if (s.intel.google?.stats) growStats(s.intel.google, ctx.now);
      return structuredClone(s);
    });
    const prev = state.intel.reports[0];
    const data = buildReportData(state, ctx.now, prev);

    let narrative: Narrative;
    let source: WeeklyReport["source"] = "mock";
    if (ctx.mode === "live") {
      try {
        narrative = await liveNarrative(data, state, ctx.user);
        source = "live";
      } catch {
        narrative = mockNarrative(data, state, ctx.user, ctx.now);
      }
    } else {
      narrative = mockNarrative(data, state, ctx.user, ctx.now);
    }

    return ctx.update((s) => {
      if (s.intel.reports.some((r) => r.weekStart === weekStart)) {
        return { ok: true, summary: "This week's report was already sent.", data: { skipped: "already_sent" } };
      }
      const report: WeeklyReport = {
        id: randomUUID(),
        weekStart: data.weekStart,
        weekEnd: data.weekEnd,
        createdAt: ctx.now.toISOString(),
        metrics: data.metrics,
        totals: data.totals,
        topPosts: data.topPosts,
        dailyReach: data.dailyReach,
        source,
        ...narrative,
      };
      s.intel.reports.unshift(report);
      if (s.intel.reports.length > MAX_REPORTS) s.intel.reports.length = MAX_REPORTS;
      logActivity(s, {
        kind: "report",
        status: "done",
        title: `Your weekly report is ready: ${report.headline}`,
        href: "/reports",
      });
      if (s.core.settings.notifyOnWhatsApp) {
        report.sentToWhatsAppAt = ctx.now.toISOString();
        logActivity(s, { kind: "report", status: "done", title: "Sent your weekly report on WhatsApp (simulated)", href: "/reports" });
      }
      return { ok: true, summary: `Weekly report for ${report.weekStart}: ${report.headline}`, data: { reportId: report.id } };
    });
  },
};

export const reports: ModuleExports = {
  tools: [weeklyReport as unknown as AgentTool],
  approvalHandlers: {},
};
