import { shareImage, shareImageSize } from "@/lib/brand/share-image";
import { getExample } from "@/lib/examples";

export const alt = "A sample question and answer from Prestyj";
export const size = shareImageSize;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const example = getExample((await params).slug);
  return shareImage({
    headline: example?.question ?? "Hard questions. Answers you can check.",
    detail: example?.verdict ?? "See a sample answer and the source behind it.",
    footer: "A made-up example from Prestyj",
  });
}
