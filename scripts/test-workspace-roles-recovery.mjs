import assert from "node:assert/strict";

// Simulate a legacy request replaced by the same applicant during review.
// Intercept both queue reads and the decision so no staff role can change.
export async function checkStaffReviewRecovery({ page, main, checkWidth }) {
  assert.ok(["127.0.0.1", "localhost"].includes(new URL(page.url()).hostname));
  const queue = main.getByRole("region", { name: "Pending staff approvals" });
  const refresh = queue.getByRole("button", { name: "Refresh", exact: true });
  const applicant = {
    id: "b658f1c2-054c-4e89-b87d-2286c5059359",
    name: "Review fixture",
    email: "review-fixture@example.test",
    currentRole: "student",
    requestedRole: "instructor",
    requestedAt: "2026-01-01T10:00:00Z",
  };
  const endpoint = "**/api/admin/access-requests*";
  const decisions = [];
  const replacement = "2026-01-02T12:00:00Z";
  const intercept = route => {
    if (route.request().method() === "POST") {
      decisions.push(route.request().postDataJSON());
      return route.fulfill({ status: 409, json: { error: "This staff request changed since review." } });
    }
    const current = decisions.length ? { ...applicant, requestedAt: replacement } : applicant;
    return route.fulfill({ json: { requests: [current], nextOffset: null, note: "" } });
  };
  const reason = "Review the application again";
  const confirmations = [];
  const respond = async dialog => {
    if (dialog.type() === "prompt") await dialog.accept(reason);
    else {
      confirmations.push(dialog.message());
      if (dialog.type() === "confirm" && dialog.message().includes(applicant.email)) await dialog.accept();
      else await dialog.dismiss();
    }
  };
  await page.route(endpoint, intercept);
  try {
    await refresh.click();
    const form = queue.getByRole("form", { name: "Review Instructor request from " + applicant.email });
    await form.waitFor();
    await form.getByRole("textbox").fill("01/01/2099 1:00 PM");
    await checkWidth(page, "Admin staff review");
    page.on("dialog", respond);
    await form.getByRole("button", { name: "Decline", exact: true }).click();
    await queue.getByRole("alert").filter({ hasText: "changed since review" }).waitFor();
    assert.equal(confirmations.length, 1);
    assert.deepEqual(decisions, [{
      action: "decline", reason, id: applicant.id, expectedRole: applicant.requestedRole,
      expectedRequestedAt: applicant.requestedAt,
    }]);
    assert.equal(await queue.getByRole("form").count(), 0);
    await queue.locator("button:focus").waitFor();
    assert.ok(await refresh.evaluate(button => button === document.activeElement));
    await refresh.press("Enter");
    await form.waitFor();
    assert.equal(await queue.locator("time").getAttribute("datetime"), replacement);
    assert.equal(await form.getByRole("textbox").inputValue(), "");
    assert.equal(await queue.getByRole("alert").count(), 0);
  } finally {
    page.off("dialog", respond);
    await page.unroute(endpoint, intercept);
  }
}
