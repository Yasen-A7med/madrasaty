export default function LecturesLoading() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6">
      <div className="h-36 w-full animate-pulse rounded-[2rem] bg-[var(--bg-sunken)]" />
      <div className="h-24 w-full animate-pulse rounded-3xl bg-[var(--bg-sunken)]" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3, 4, 5, 6].map((idx) => (
          <div
            key={idx}
            className="h-72 animate-pulse rounded-3xl bg-[var(--bg-sunken)]"
          />
        ))}
      </div>
    </div>
  );
}
