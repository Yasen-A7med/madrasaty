export default function SchoolLoading() {
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6">
      <div className="h-28 w-full animate-pulse rounded-3xl bg-[var(--bg-sunken)]" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((idx) => (
          <div
            key={idx}
            className="h-36 animate-pulse rounded-3xl bg-[var(--bg-sunken)]"
          />
        ))}
      </div>
    </div>
  );
}
