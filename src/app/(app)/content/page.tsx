import { requireUser } from "@/lib/session";
import { getAutopilot } from "@/lib/store/autopilot";
import { activeCampaign } from "@/lib/store/core";
import { outputs, pendingUploadTasks, uploads, uploadsForTask } from "@/lib/media/library";
import { ActionButton } from "@/components/ActionButton";
import { UploadWidget } from "@/components/content/UploadWidget";
import { MediaTile } from "@/components/content/MediaTile";
import { OutputCard } from "@/components/content/OutputCard";
import { finishUploading, requestShotList, skipUploading } from "./actions";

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
      <header>
        <h1 className="font-display text-3xl font-bold">📸 Content Studio</h1>
        <p className="mt-1 text-muted">
          You shoot real photos and clips on your phone. I turn them into branded posts and Reels.
        </p>
      </header>

      {/* 1. What the agent is asking for */}
      {tasks.map((task) => {
        const got = uploadsForTask(state, task.id);
        const wantPhotos = task.payload.shots.filter((s) => s.kind === "photo").length;
        const wantClips = task.payload.shots.length - wantPhotos;
        return (
          <section key={task.id} className="card border-2 border-brand/40 p-4 md:p-6">
            <p className="text-xs font-semibold uppercase tracking-wide text-brand">I need your help</p>
            <h2 className="mt-1 text-xl font-bold">{task.title}</h2>
            {campaignName(task.payload.campaignId) && (
              <p className="text-sm text-muted">Campaign: {campaignName(task.payload.campaignId)}</p>
            )}
            <p className="mt-2 text-sm">{task.description}</p>

            <ol className="mt-4 grid gap-2 md:grid-cols-2">
              {task.payload.shots.map((shot, i) => (
                <li key={shot.id} className="flex gap-3 rounded-xl bg-background p-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-soft text-sm font-bold text-brand">
                    {i + 1}
                  </span>
                  <span className="text-sm">
                    <span className="font-semibold">
                      {shot.kind === "clip" ? "🎬" : "📷"} {shot.label}
                    </span>
                    {shot.seconds && <span className="ml-1 text-xs text-muted">({shot.seconds}, vertical)</span>}
                    {shot.tip && <span className="mt-0.5 block text-xs text-muted">{shot.tip}</span>}
                  </span>
                </li>
              ))}
            </ol>

            <div className="mt-5 grid gap-4 md:grid-cols-2">
              <UploadWidget taskId={task.id} />
              <div>
                <p className="text-sm font-semibold">
                  Got {got.photos.length}/{wantPhotos} photos · {got.clips.length}/{wantClips} clips
                </p>
                {got.photos.length + got.clips.length > 0 ? (
                  <div className="mt-2 grid grid-cols-4 gap-2">
                    {[...got.photos, ...got.clips].map((m) => (
                      <MediaTile key={m.id} asset={m} />
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-muted">Nothing yet. Even 2–3 photos are enough to start.</p>
                )}
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-start gap-3 border-t border-line pt-4">
              <ActionButton action={finishUploading.bind(null, task.id)} pendingText="Making your posts… (up to a minute)">
                ✅ Done uploading, make my posts
              </ActionButton>
              <ActionButton action={skipUploading.bind(null, task.id)} variant="ghost" pendingText="Skipping…">
                Skip this time
              </ActionButton>
            </div>
          </section>
        );
      })}

      {tasks.length === 0 && (
        <section className="card p-4 md:p-6">
          {campaign ? (
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <h2 className="font-bold">Campaign running: {campaign.name}</h2>
                <p className="text-sm text-muted">Have fresh photos or clips? I&apos;ll send you a shot list.</p>
              </div>
              <ActionButton action={requestShotList.bind(null, campaign.id)} variant="ghost" pendingText="Preparing…">
                📋 Send me a shot list
              </ActionButton>
            </div>
          ) : (
            <p className="text-sm text-muted">
              No photo requests right now. When a campaign starts, I&apos;ll ask you for a few photos and short clips here.
            </p>
          )}
        </section>
      )}

      {/* 2. What the agent made */}
      <section>
        <h2 className="text-xl font-bold">Posts &amp; Reels I made</h2>
        {made.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Nothing yet. Upload photos above and tap &ldquo;Done uploading&rdquo;.</p>
        ) : (
          <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {made.map((m) => (
              <OutputCard key={m.id} asset={m} post={m.postId ? posts.get(m.postId) : undefined} />
            ))}
          </div>
        )}
      </section>

      {/* 3. Everything the owner sent */}
      <section>
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold">Your photos &amp; clips</h2>
          <span className="text-sm text-muted">{library.length} files</span>
        </div>
        {library.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Your uploads will appear here.</p>
        ) : (
          <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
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
