import { ApplicationError } from "../server/errors.ts";

type Decision =
  "submit" | "appeal" | "correct" | "approve" | "reject" | "revoke";
export type OwnershipEvent = {
  action: Decision;
  at: string;
  actor: string;
  text: string;
};
export type Ownership = {
  status: "pending" | "returned" | "verified" | "rejected";
  revision: string;
  history: OwnershipEvent[];
};
export type BranchView = {
  id: string;
  name: string;
  location: string;
  ownership?: Ownership;
};

export function reviewOwnership(
  previous: Ownership | undefined,
  owner: string,
  actor: string,
  admin: boolean,
  input: Record<string, unknown>,
  revision: string,
): Ownership {
  const { action, text, confirmed, expected } = input;
  if (expected !== (previous?.revision ?? "initial"))
    throw new ApplicationError(
      "Branch changed. Review the latest evidence.",
      409,
    );
  if (confirmed !== true || (admin ? owner === actor : owner !== actor))
    throw new ApplicationError("Independent review required.", 403);
  if (
    typeof text !== "string" ||
    text.trim().length < 10 ||
    text.length > 600 ||
    /[\x00-\x1f]/.test(text)
  )
    throw new ApplicationError(
      "Enter a single line of 10–600 characters.",
      400,
    );
  const history = previous?.history ?? [];
  let status: Ownership["status"];
  if (admin) {
    if (
      action !== "approve" &&
      action !== "correct" &&
      action !== "reject" &&
      action !== "revoke"
    )
      throw new ApplicationError("Choose a decision.", 400);
    if (previous?.status !== (action === "revoke" ? "verified" : "pending"))
      throw new ApplicationError("Review the current branch status.", 409);
    if (history.at(-1)?.action === "appeal" && history.at(-2)?.actor === actor)
      throw new ApplicationError(
        "Another administrator must review the appeal.",
        403,
      );
    status =
      action === "approve"
        ? "verified"
        : action === "correct"
          ? "returned"
          : "rejected";
  } else {
    if (action !== "submit" && action !== "appeal")
      throw new ApplicationError(
        "Only administrators can decide ownership.",
        403,
      );
    if (
      previous?.status === "pending" ||
      previous?.status === "verified" ||
      (action === "appeal" && previous?.status !== "rejected")
    )
      throw new ApplicationError(
        "This branch is not eligible for that submission.",
        409,
      );
    status = "pending";
  }
  return {
    status,
    revision,
    history: [
      ...history,
      { action, text, actor, at: new Date().toISOString() },
    ],
  };
}
