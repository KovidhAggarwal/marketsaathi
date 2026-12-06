import { requireUser } from "@/lib/session";
import { getAutopilot } from "@/lib/store/autopilot";
import { activeCampaign } from "@/lib/store/core";
import { outputs, pendingUploadTasks, uploads, uploadsForTask } from "@/lib/media/library";
import { ActionButton } from "@/components/ActionButton";
import { UploadWidget } from "@/components/content/UploadWidget";
import { MediaTile } from "@/components/content/MediaTile";
import { OutputCard } from "@/components/content/OutputCard";
import { finishUploading, requestShotList, skipUploading } from "./actions";
import { Icon } from "@/components/ui/Icon";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader, SectionHeader } from "@/components/ui/PageHeader";

export const dynamic = "force-dynamic";

export default async function ContentPage() {
  const user = await requireUser();
  const state = await getAutopilot(user.id);
  const tasks = pendingUploadTasks(state);
  const library = uploads(state);
  const made = outputs(state);
  const posts = new Map(state.core.posts.map((p) => [p.id, p]));
  const campaign = activeCampaign(state);
  const campaignName = (id?: string) => state.core.campaigns.find((c) => c.id === id)?.name;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Autopilot"
        title="Content Studio"
        description="You shoot real photos and clips on your phone. I turn them into branded posts and Reels."
      />

      {/* 1. What the agent is asking for */}
      {tasks.map((task) => {
        const got = uploadsForTask(state, task.id);
        const wantPhotos = task.payload.shots.filter((s) => s.kind === "photo").length;
        const wantClips = task.payload.shots.length - wantPhotos;
        return (
          <section key={task.id} className="card overflow-hidden ring-1 ring-brand/20">
            <div className="p-5 md:p-7">
            <div className="flex flex-wrap items-center gap-2">
              <span className="badge badge-brand">
                <Icon name="camera" size={12} /> I need your help
              </span>
              {campaignName(task.payload.campaignId) && (
                <span className="badge">Campaign: {campaignName(task.payload.campaignId)}</span>
              )}
            </div>
            <h2 className="mt-3 font-display text-[1.4rem] font-semibold leading-tight text-foreground">{task.title}</h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">{task.description}</p>

            <p className="eyebrow mt-6">Shot list</p>
            <ol className="mt-2 grid gap-2 md:grid-cols-2">
              {task.payload.shots.map((shot, i) => (
                <li key={shot.id} className="flex gap-3 rounded-xl border border-line bg-surface-2/40 p-3">
                  <span className="tabular flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface text-xs font-semibold text-foreground ring-1 ring-line">
                    {i + 1}
                  </span>
                  <div className="min-w-0 text-sm">
                    <p className="font-semibold leading-snug text-foreground">{shot.label}</p>
                    <p className="mt-1 flex items-center gap-1 text-xs font-medium text-ink-2">
                      <Icon name={shot.kind === "clip" ? "video" : "image"} size={13} className="text-muted" />
                      {shot.kind === "clip" ? `Clip${shot.seconds ? ` · ${shot.seconds}, vertical` : ""}` : "Photo"}
                    </p>
                    {shot.tip && <p className="mt-1 text-xs leading-relaxed text-muted">{shot.tip}</p>}
                  </div>
                </li>
              ))}
            </ol>

            <div className="mt-6 grid gap-5 md:grid-cols-2">
              <UploadWidget taskId={task.id} />
              <div>
                <p className="tabular text-sm font-semibold text-foreground">
                  Got {got.photos.length}/{wantPhotos} photos · {got.clips.length}/{wantClips} clips
                </p>
                <div className="progress mt-2">
                  <span
                    style={{
                      width: `${Math.min(100, Math.round(((got.photos.length + got.clips.length) / Math.max(1, task.payload.shots.length)) * 100))}%`,
                    }}
                  />
                </div>
                {got.photos.length + got.clips.length > 0 ? (
                  <div className="mt-3 grid grid-cols-4 gap-2">
                    {[...got.photos, ...got.clips].map((m) => (
                      <MediaTile key={m.id} asset={m} />
                    ))}
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-muted">Nothing yet. Even 2–3 photos are enough to start.</p>
                )}
              </div>
            </div>

            </div>
            <div className="flex flex-wrap items-start gap-3 border-t border-line bg-surface-2/50 px-5 py-4 md:px-7">
              <ActionButton action={finishUploading.bind(null, task.id)} pendingText="Making your posts… (up to a minute)">
                <Icon name="sparkle" size={16} /> Done uploading, make my posts
              </ActionButton>
              <ActionButton action={skipUploading.bind(null, task.id)} variant="ghost" pendingText="Skipping…">
                Skip this time
              </ActionButton>
            </div>
          </section>
        );
      })}

      {tasks.length === 0 && (
        campaign ? (
          <section className="card flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between md:p-6">
            <div className="flex gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
                <Icon name="megaphone" size={18} />
              </span>
              <div>
                <p className="eyebrow">Campaign running</p>
                <h2 className="mt-0.5 font-semibold text-foreground">{campaign.name}</h2>
                <p className="mt-0.5 text-sm text-muted">Have fresh photos or clips? I&apos;ll send you a shot list.</p>
              </div>
            </div>
            <ActionButton action={requestShotList.bind(null, campaign.id)} variant="ghost" pendingText="Preparing…">
              <Icon name="list" size={15} /> Send me a shot list
            </ActionButton>
          </section>
        ) : (
          <EmptyState icon="camera" title="No photo requests right now">
            When a campaign starts, I&apos;ll ask you for a few photos and short clips here.
          </EmptyState>
        )
      )}

      {/* 2. What the agent made */}
      <section>
        <SectionHeader title="Posts &amp; Reels I made" actions={made.length > 0 && <span className="tabular text-muted">{made.length}</span>} />
        {made.length === 0 ? (
          <div className="card-quiet px-5 py-6 text-sm text-muted">
            Nothing yet. Upload photos and tap &ldquo;Done uploading&rdquo;. Your branded posts appear here.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {made.map((m) => (
              <OutputCard key={m.id} asset={m} post={m.postId ? posts.get(m.postId) : undefined} />
            ))}
          </div>
        )}
      </section>

      {/* 3. Everything the owner sent */}
      <section>
        <SectionHeader title="Your photos &amp; clips" actions={<span className="tabular text-muted">{library.length} files</span>} />
        {library.length === 0 ? (
          <p className="text-sm text-muted">Your uploads will appear here.</p>
        ) : (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
            {library.map((m) => (
              <MediaTile key={m.id} asset={m} />
            ))}
          </div>
        )}
        {tasks.length === 0 && (
          <div className="mt-4 max-w-md">
            <UploadWidget compact />
          </div>
        )}
      </section>
    </div>
  );
}
