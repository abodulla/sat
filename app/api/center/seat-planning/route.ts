import { centerPlanningRoute } from "@/lib/server/center-planning";
import { seatPlanning } from "@/lib/server/center-seat-planning";
export const dynamic = "force-dynamic";
const handle = centerPlanningRoute(seatPlanning);
export { handle as GET, handle as POST };
