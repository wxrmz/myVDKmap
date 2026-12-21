import { ImageResponse } from "next/og";
import { HouseGlyph } from "@/components/HouseGlyph";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(<HouseGlyph size={size.width} />, size);
}
