export default function AdminSectionLoading() {
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5 px-4 py-6 sm:px-6">
      <div className="h-24 w-full animate-pulse rounded-3xl bg-[var(--bg-sunken)]" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((idx) => (
          <div
            key={idx}
            className="h-28 animate-pulse rounded-2xl bg-[var(--bg-sunken)]"
          />
        ))}
      </div>
      <div className="h-64 w-full animate-pulse rounded-3xl bg-[var(--bg-sunken)]" />
    </div>
  );
}
