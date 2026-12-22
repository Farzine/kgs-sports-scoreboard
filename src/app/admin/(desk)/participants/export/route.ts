import { toFailure } from "@/server/action";
import { exportParticipants } from "@/server/participants";
import { assertUser, requireWorkspace } from "@/server/session";

export async function GET() {
  try {
    const user = await assertUser();
    const { event } = await requireWorkspace();
    return new Response(await exportParticipants(user, event.id), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="participants-${event.slug}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return Response.json(toFailure(error), { status: 403 });
  }
}
