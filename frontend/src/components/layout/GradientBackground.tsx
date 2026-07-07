"use client";

export function GradientBackground() {
  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
      {/* Blob 1 — top left */}
      <div
        className="blob"
        style={{
          width: 600,
          height: 600,
          top: "-15%",
          left: "-10%",
          background: "radial-gradient(circle, rgba(254,1,154,0.12) 0%, transparent 70%)",
        }}
      />
      {/* Blob 2 — bottom right */}
      <div
        className="blob"
        style={{
          width: 500,
          height: 500,
          bottom: "-10%",
          right: "-8%",
          background: "radial-gradient(circle, rgba(254,1,154,0.09) 0%, transparent 70%)",
        }}
      />
      {/* Blob 3 — center */}
      <div
        className="blob"
        style={{
          width: 400,
          height: 400,
          top: "35%",
          left: "45%",
          transform: "translate(-50%, -50%)",
          background: "radial-gradient(circle, rgba(254,1,154,0.05) 0%, transparent 70%)",
        }}
      />
      {/* Subtle grid overlay */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: `
            linear-gradient(rgba(255,255,255,0.015) 1px, transparent 1px),
            linear-gradient(90deg, rgba(255,255,255,0.015) 1px, transparent 1px)
          `,
          backgroundSize: "64px 64px",
        }}
      />
    </div>
  );
}
