import { ImageResponse } from "next/og";

export const size = {
  width: 1200,
  height: 630,
};

export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px",
          backgroundColor: "#000000",
          color: "#FFFFFF",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
            fontSize: "24px",
            fontWeight: 600,
          }}
        >
          <div
            style={{
              width: "40px",
              height: "40px",
              borderRadius: "8px",
              backgroundColor: "#E8C547",
              color: "#000000",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "18px",
              fontWeight: 700,
            }}
          >
            WA
          </div>
          <span>WebAssist AI</span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "24px", maxWidth: "880px" }}>
          <div style={{ fontSize: "60px", lineHeight: 1.05, fontWeight: 600, letterSpacing: "-0.025em" }}>
            Answer visitor questions from your own policies, without guessing.
          </div>
          <div style={{ fontSize: "24px", lineHeight: 1.4, color: "#A1A1AA" }}>
            Bangla, English, and Banglish website support with citations, strict tenant isolation, and human handover.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            gap: "24px",
            fontSize: "18px",
            color: "#A1A1AA",
            borderTop: "1px solid #313131",
            paddingTop: "24px",
          }}
        >
          <span>Single script embed</span>
          <span style={{ color: "#E8C547" }}>Strict fallback policy</span>
          <span>Team inbox handover</span>
        </div>
      </div>
    ),
    { ...size },
  );
}
