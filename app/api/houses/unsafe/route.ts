import { NextResponse } from "next/server";
import { serverError } from "@/lib/ai/http";
import { unsafeHouses } from "@/lib/search";

export function GET() {
  try {
    return NextResponse.json(unsafeHouses(), { headers: { "Cache-Control": "public, max-age=86400" } });
  } catch (e) {
    return serverError(e);
  }
}
