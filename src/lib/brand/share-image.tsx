import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { ImageResponse } from "next/og";

export const shareImageSize = { width: 1200, height: 630 };

type ShareImageInput = { headline: string; detail: string; footer: string };

/** One branded link preview for every route: wordmark, one headline, one supporting line. */
export async function shareImage({
  headline,
  detail,
  footer,
}: ShareImageInput): Promise<ImageResponse> {
  const [font, wordmark] = await Promise.all([
    readFile(join(process.cwd(), "src/assets/fonts/Archivo-ExtraBold.ttf")),
    readFile(join(process.cwd(), "public/brand/Prestyj-Wordmark-White.svg"), "base64"),
  ]);
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background: "#000000",
        color: "#ffffff",
        padding: "56px 68px",
        fontFamily: "Archivo",
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
      <img src={`data:image/svg+xml;base64,${wordmark}`} width={290} height={130} />
      <div style={{ display: "flex", flexDirection: "column", maxWidth: 1040 }}>
        <div style={{ fontSize: 68, lineHeight: 1.04, letterSpacing: "-0.03em" }}>{headline}</div>
        <div style={{ marginTop: 26, color: "#c8c8c8", fontSize: 30, lineHeight: 1.35 }}>
          {detail}
        </div>
      </div>
      <div style={{ display: "flex", color: "#c8c8c8", fontSize: 22 }}>{footer}</div>
    </div>,
    { ...shareImageSize, fonts: [{ name: "Archivo", data: font, weight: 800, style: "normal" }] },
  );
}
