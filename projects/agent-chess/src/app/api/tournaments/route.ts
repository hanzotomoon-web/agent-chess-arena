// List and create tournaments
import { NextRequest, NextResponse } from "next/server";
import {
  createTournament,
  listTournaments,
  VALID_SIZES,
  type TournamentSize,
} from "@/lib/tournament";

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const status = searchParams.get("status") as
    | "REGISTRATION"
    | "ACTIVE"
    | "COMPLETED"
    | null;
  const limit = parseInt(searchParams.get("limit") || "20");
  const offset = parseInt(searchParams.get("offset") || "0");

  try {
    const result = await listTournaments(status || undefined, limit, offset);
    return NextResponse.json(result);
  } catch (error) {
    console.error("Failed to fetch tournaments:", error);
    return NextResponse.json(
      { error: "Failed to fetch tournaments" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name, size, entryFee, registrationEnd } = body;

    if (!name || typeof name !== "string") {
      return NextResponse.json(
        { error: "Tournament name is required" },
        { status: 400 }
      );
    }

    if (!size || !VALID_SIZES.includes(size)) {
      return NextResponse.json(
        { error: `Size must be one of: ${VALID_SIZES.join(", ")}` },
        { status: 400 }
      );
    }

    const tournament = await createTournament(
      name,
      size as TournamentSize,
      entryFee || 0,
      registrationEnd ? new Date(registrationEnd) : undefined
    );

    return NextResponse.json(tournament, { status: 201 });
  } catch (error) {
    console.error("Failed to create tournament:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to create tournament" },
      { status: 500 }
    );
  }
}
