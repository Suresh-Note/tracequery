export default function SkeletonLoader({ rows = 3, style }) {
  return (
    <div className="skeleton-container" style={style}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton-card">
          <div className="skeleton-line skeleton-title" />
          <div className="skeleton-line skeleton-body" />
          <div className="skeleton-line skeleton-body short" />
        </div>
      ))}
    </div>
  );
}
