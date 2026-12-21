import { NextResponse } from "next/server";
import { serverError } from "@/lib/ai/http";
import { getUkRating } from "@/lib/ukRating";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await getUkRating());
  } catch (e) {
    return serverError(e);
  }
}
