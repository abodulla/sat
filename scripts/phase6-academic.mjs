import { verifyCorrections } from "./phase6-corrections.mjs";

export async function runAcademic(context) {
  await verifyCorrections(context);
  await (await import("./phase6-student.mjs")).runStudent(context);
  await (await import("./phase6-teaching.mjs")).runTeaching(context);
  await (await import("./phase6-family.mjs")).runFamily(context);
  await (await import("./phase6-center.mjs")).runCenter(context);
  await (await import("./phase6-admin.mjs")).runAdmin(context);
}
