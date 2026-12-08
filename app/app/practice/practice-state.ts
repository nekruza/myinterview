import {
  INTERVIEWERS,
  getDefaultInterviewerForSpecialty,
  getInterviewerById,
  type Interviewer,
  type InterviewerSpecialty,
} from "@/lib/interviewers";

export interface DetailedFeedback {
  company: string;
  role: string;
  interviewType: string;
  verdict: string;
  score: number;
  summary: string;
  categories: Array<{ name: string; score: number; comment: string }>;
  strengths: string[];
  improvements: string[];
  tips: string[];
  questions: Array<{ question: string; score: number; answer: string; feedback: string }>;
}

// ── Session flow: setup → chat → complete ────────────────────────────────────

/**
 * One value for the whole session lifecycle, so fields that only make sense
 * in one phase (the transcript stats, the AI feedback) cannot leak into
 * another, and "Practice again" is a single action instead of six setters.
 */
export type SessionFlow =
  | { phase: "setup" }
  | { phase: "chat"; sessionId: string }
  | {
      phase: "complete";
      sessionId: string;
      duration: string;
      questionCount: number;
      feedback: DetailedFeedback | null;
      feedbackLoading: boolean;
    };

export type SessionFlowAction =
  | { type: "started"; sessionId: string }
  | { type: "completed"; duration: string; questionCount: number }
  | { type: "feedbackReceived"; sessionId: string; feedback: DetailedFeedback }
  | { type: "feedbackFailed"; sessionId: string }
  | { type: "reset" };

export const INITIAL_SESSION_FLOW: SessionFlow = { phase: "setup" };

export function sessionFlowReducer(state: SessionFlow, action: SessionFlowAction): SessionFlow {
  switch (action.type) {
    case "started":
      return { phase: "chat", sessionId: action.sessionId };
    case "completed":
      if (state.phase !== "chat") return state;
      return {
        phase: "complete",
        sessionId: state.sessionId,
        duration: action.duration,
        questionCount: action.questionCount,
        feedback: null,
        feedbackLoading: true,
      };
    case "feedbackReceived":
    case "feedbackFailed":
      // Grading is slow. If the user has already moved on to another session,
      // a late answer for the old one must not land on the new screen.
      if (state.phase !== "complete" || state.sessionId !== action.sessionId) return state;
      return {
        ...state,
        feedback: action.type === "feedbackReceived" ? action.feedback : null,
        feedbackLoading: false,
      };
    case "reset":
      return INITIAL_SESSION_FLOW;
  }
}

// ── Setup choices ────────────────────────────────────────────────────────────

const STYLE_TO_SPECIALTY: Record<string, InterviewerSpecialty> = {
  technical: "technical",
  behavioral: "behavioural",
  case: "case",
};

/**
 * Which interviewer the setup screen shows. Nothing is copied into state: the
 * user's own pick wins, then a `?interviewer=` link (from the dashboard
 * cards), then the interview style saved in their profile, then the default.
 * Because it is worked out on every render, the profile arriving late can
 * never override a pick the user has already made.
 */
export function resolveInterviewer({
  chosenId,
  linkedId,
  savedStyle,
}: {
  chosenId: string | null;
  linkedId: string | null;
  savedStyle: string | null | undefined;
}): Interviewer {
  if (chosenId) return getInterviewerById(chosenId);
  const linked = INTERVIEWERS.find((i) => i.id === linkedId);
  if (linked) return linked;
  const savedSpecialty = savedStyle ? STYLE_TO_SPECIALTY[savedStyle] : undefined;
  return getDefaultInterviewerForSpecialty(savedSpecialty ?? "case");
}

/** The level to preselect from the saved profile ("student" maps to junior). */
export function levelFromProfile(experienceLevel: string | null | undefined): string {
  if (!experienceLevel) return "mid";
  return experienceLevel === "student" ? "junior" : experienceLevel;
}
