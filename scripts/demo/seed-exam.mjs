import assert from "node:assert/strict";

// Submit synthetic choices through the normal exam controller. Never read keys,
// change the clock or build a result. Use a second learner for the timed exam
// so the primary account can still practice and use the study assistant.
export async function seedExam({ api }) {
  for (const role of ["student", "learner2"]) {
    const resume = role === "learner2";
    const workspace = await api(role, "/api/workspace");
    assert.ok(
      workspace.data && !workspace.data.activeExam,
      "Expected a fresh learner workspace",
    );
    const { exam, accessToken } = await api(role, "/api/exams", {
      action: "start",
      format: "sat-practice",
      formId: "studio-demo-form-a",
      ...(!resume && { formModuleIndex: 0 }),
    });
    const request = (body) =>
      api(role, "/api/exams/" + exam.id, body, body ? "POST" : "GET", {
        "x-exam-token": accessToken,
      });
    let view = exam;
    for (let moduleIndex = 0; moduleIndex < (resume ? 2 : 1); moduleIndex++) {
      assert.equal(view.module.questions.length, 27);
      const answers = view.module.questions.map(({ id }, index) => ({
        id,
        answer: (index * 3 + Math.floor(index / 5) + moduleIndex) % 4,
      }));
      view = await request({ action: "submit", moduleIndex, answers });
    }
    const confirmed = await request();
    const data = workspace.data;
    if (resume) {
      assert.ok(confirmed.breakUntil && !confirmed.module && !confirmed.result);
      assert.equal(confirmed.moduleIndex, 2);
      assert.ok(confirmed.completedModules.every((m) => m.correct == null));
      data.activeExam = {
        id: exam.id,
        accessToken,
        answers: {},
        questionIndex: 0,
        moduleIndex: 2,
        flaggedQuestionIds: [],
      };
    } else {
      assert.equal(confirmed.result.total, 27);
      assert.ok(
        (await api(role, "/api/exams/history")).records.some(
          (r) => r.id === exam.id,
        ),
      );
      data.mockExams = [confirmed.result, ...(data.mockExams ?? [])];
    }
    await api(
      role,
      "/api/workspace",
      { data, expectedRevision: workspace.revision },
      "PUT",
    );
    const saved = (await api(role, "/api/workspace")).data;
    assert.ok(
      (resume ? saved.activeExam?.id : saved.mockExams?.[0]?.id) === exam.id,
      "Missing exam after reload",
    );
  }
}
