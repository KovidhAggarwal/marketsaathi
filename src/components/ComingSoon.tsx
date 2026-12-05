export function ComingSoon({ title, icon, owner, text }: { title: string; icon: string; owner: string; text: string }) {
  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-bold">
        {icon} {title}
      </h1>
      <div className="card p-10 text-center text-muted">
        <p className="text-4xl">{icon}</p>
        <p className="mt-3">{text}</p>
        <p className="mt-2 text-xs">Being built by the &ldquo;{owner}&rdquo; module.</p>
      </div>
    </div>
  );
}
