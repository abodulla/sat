import { centerPlanningRoute } from "@/lib/server/center-planning";
import { centerAssistant } from "@/lib/server/center-assistant";
export const dynamic = "force-dynamic";
const handle = centerPlanningRoute(centerAssistant);
export { handle as GET, handle as POST };
