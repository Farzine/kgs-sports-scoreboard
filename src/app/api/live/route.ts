import { getRevision } from "@/server/public";

export const dynamic = "force-dynamic";

/**
 * Tells open pages whether anything changed. The CDN answers for one second,
 * so any number of spectators costs about one database read per second.
 */
export async function GET() {
  try {
    return Response.json(
      { revision: await getRevision() },
      {
        headers: {
          "Cache-Control":
            "public, max-age=0, s-maxage=1, stale-while-revalidate=5",
        },
      },
    );
  } catch (error) {
    console.error(error);
    return Response.json(
      { revision: null },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
