import { shareImage, shareImageSize } from "@/lib/brand/share-image";

export const alt =
  "Prestyj. You bought the software. Your team still does the work by hand. Custom software for firms trusted with other people's money, property or private information.";
export const size = shareImageSize;
export const contentType = "image/png";

export default function Image() {
  return shareImage({
    headline: "You bought the software. Your team still does the work by hand.",
    detail: "Less chasing, checking, retyping and following up.",
    footer: "For firms trusted with other people’s money, property or private information",
  });
}
