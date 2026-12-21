export function HouseGlyph({ size }: { size: number }) {
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#111113" }}>
      <svg width={size * 0.6} height={size * 0.6} viewBox="0 0 24 24" fill="#ffffff">
        <path d="M12 3 2 11.5h3V21h5.5v-6h3v6H19v-9.5h3z" />
      </svg>
    </div>
  );
}
