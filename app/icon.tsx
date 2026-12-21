import { ImageResponse } from "next/og";
import { HouseGlyph } from "@/components/HouseGlyph";

const SIZES = [192, 512];

export function generateImageMetadata() {
  return SIZES.map((s) => ({ id: String(s), size: { width: s, height: s }, contentType: "image/png" }));
}

export default async function Icon({ id }: { id: Promise<string> | string }) {
  const size = Number(await id);
  return new ImageResponse(<HouseGlyph size={size} />, { width: size, height: size });
}
