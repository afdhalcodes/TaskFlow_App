export default function StitchIcon({ name, size = 18, className = '', style = {} }) {
  return (
    <span
      className={`material-symbols-outlined ${className}`.trim()}
      style={{ fontSize: `${size}px`, ...style }}
      aria-hidden="true"
    >
      {name}
    </span>
  );
}
