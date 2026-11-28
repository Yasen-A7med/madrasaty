export default function RootLoading() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6">
      <div className="h-16 w-full animate-pulse rounded-2xl bg-[var(--bg-sunken)]" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="h-56 animate-pulse rounded-3xl bg-[var(--bg-sunken)] lg:col-span-6" />
        <div className="h-56 animate-pulse rounded-3xl bg-[var(--bg-sunken)] lg:col-span-6" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((idx) => (
          <div
            key={idx}
            className="h-28 animate-pulse rounded-2xl bg-[var(--bg-sunken)]"
          />
        ))}
      </div>
    </div>
  );
}
