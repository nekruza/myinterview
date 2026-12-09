/**
 * Who has the floor in a live practice call.
 *
 * Transitions come from three places: the user (pause, end), the local
 * speech pipeline (request a reply, read it out, hand the turn back) and,
 * in realtime mode, the voice agent (its reported state and its audio
 * level). The rule that matters most — once the user has paused or chosen
 * to end, the agent cannot take the call back — lives here, in one place,
 * instead of being repeated (and missed) at each call site.
 */
export type ConversationState =
  | "initializing"
  | "ai_speaking"
  | "listening"
  | "processing"
  | "paused"
  | "ending";

export type AgentState = "idle" | "speaking" | "listening" | "processing";

export type ConversationAction =
  /** A reply was requested from the AI. */
  | { type: "processing" }
  /** Text-to-speech started reading the AI's reply. */
  | { type: "aiSpeaking" }
  /** The user's turn to speak. */
  | { type: "listening" }
  | { type: "pause" }
  | { type: "resume" }
  /** The user asked to end the session (confirmation pending). */
  | { type: "end" }
  /** The user backed out of ending. */
  | { type: "cancelEnd" }
  /** Realtime mode: the agent reported a new state. */
  | { type: "agent"; agentState: AgentState }
  /** Realtime mode: the agent's audio started, or has been silent long enough. */
  | { type: "agentAudio"; speaking: boolean };

/** Paused or ending: states only the user can leave. */
export function isHeldByUser(state: ConversationState) {
  return state === "paused" || state === "ending";
}

export function conversationReducer(
  state: ConversationState,
  action: ConversationAction
): ConversationState {
  switch (action.type) {
    case "processing":
      return "processing";
    case "aiSpeaking":
      return isHeldByUser(state) ? state : "ai_speaking";
    case "listening":
    case "resume":
    case "cancelEnd":
      return "listening";
    case "pause":
      return "paused";
    case "end":
      return "ending";
    case "agent":
      if (isHeldByUser(state)) return state;
      switch (action.agentState) {
        case "speaking":
          return "ai_speaking";
        case "listening":
          return "listening";
        case "processing":
          return "processing";
        case "idle":
          // Idle before the call is up just means "not connected yet".
          return state === "initializing" ? state : "listening";
      }
      return state;
    case "agentAudio":
      if (isHeldByUser(state)) return state;
      if (action.speaking) return "ai_speaking";
      return state === "ai_speaking" ? "listening" : state;
  }
}
