import {
  INITIAL_SESSION_FLOW,
  levelFromProfile,
  resolveInterviewer,
  sessionFlowReducer,
  type DetailedFeedback,
  type SessionFlow,
} from "../practice-state";
import { getDefaultInterviewerForSpecialty } from "@/lib/interviewers";

const FEEDBACK = { score: 8, verdict: "Strong Pass" } as DetailedFeedback;

function completeFlow(sessionId = "s1"): SessionFlow {
  const chat = sessionFlowReducer(INITIAL_SESSION_FLOW, { type: "started", sessionId });
  return sessionFlowReducer(chat, { type: "completed", duration: "12:30", questionCount: 6 });
}

describe("sessionFlowReducer", () => {
  it("moves from setup to chat when a session starts", () => {
    expect(sessionFlowReducer(INITIAL_SESSION_FLOW, { type: "started", sessionId: "s1" })).toEqual({
      phase: "chat",
      sessionId: "s1",
    });
  });

  it("completes with the transcript stats and waits for grading", () => {
    expect(completeFlow()).toEqual({
      phase: "complete",
      sessionId: "s1",
      duration: "12:30",
      questionCount: 6,
      feedback: null,
      feedbackLoading: true,
    });
  });

  it("ignores a completion outside a running session", () => {
    expect(
      sessionFlowReducer(INITIAL_SESSION_FLOW, { type: "completed", duration: "1:00", questionCount: 1 })
    ).toBe(INITIAL_SESSION_FLOW);
  });

  it("shows the feedback once graded", () => {
    const graded = sessionFlowReducer(completeFlow(), {
      type: "feedbackReceived",
      sessionId: "s1",
      feedback: FEEDBACK,
    });

    expect(graded).toMatchObject({ feedback: FEEDBACK, feedbackLoading: false });
  });

  it("stops loading when grading fails", () => {
    const failed = sessionFlowReducer(completeFlow(), { type: "feedbackFailed", sessionId: "s1" });

    expect(failed).toMatchObject({ feedback: null, feedbackLoading: false });
  });

  it("drops late feedback for a session the user already left", () => {
    // Practice again → a new session finishes before the old grading returns.
    const next = completeFlow("s2");

    expect(
      sessionFlowReducer(next, { type: "feedbackReceived", sessionId: "s1", feedback: FEEDBACK })
    ).toBe(next);
    expect(sessionFlowReducer(INITIAL_SESSION_FLOW, { type: "feedbackFailed", sessionId: "s1" })).toBe(
      INITIAL_SESSION_FLOW
    );
  });

  it("resets everything for another round", () => {
    expect(sessionFlowReducer(completeFlow(), { type: "reset" })).toEqual(INITIAL_SESSION_FLOW);
  });
});

describe("resolveInterviewer", () => {
  it("defaults to the case interviewer", () => {
    expect(resolveInterviewer({ chosenId: null, linkedId: null, savedStyle: null })).toEqual(
      getDefaultInterviewerForSpecialty("case")
    );
  });

  it("follows the saved interview style", () => {
    expect(
      resolveInterviewer({ chosenId: null, linkedId: null, savedStyle: "behavioral" }).specialty
    ).toBe("behavioural");
  });

  it("prefers a ?interviewer= link over the saved style", () => {
    expect(resolveInterviewer({ chosenId: null, linkedId: "jake", savedStyle: "case" }).id).toBe("jake");
  });

  it("ignores an unknown linked interviewer", () => {
    expect(
      resolveInterviewer({ chosenId: null, linkedId: "nobody", savedStyle: "technical" }).specialty
    ).toBe("technical");
  });

  it("never lets the profile override the user's own pick", () => {
    expect(resolveInterviewer({ chosenId: "luna", linkedId: "jake", savedStyle: "case" }).id).toBe("luna");
  });
});

describe("levelFromProfile", () => {
  it.each([
    [null, "mid"],
    ["senior", "senior"],
    ["student", "junior"],
  ])("maps %s to %s", (saved, expected) => {
    expect(levelFromProfile(saved)).toBe(expected);
  });
});
