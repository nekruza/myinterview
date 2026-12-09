import {
  conversationReducer,
  isHeldByUser,
  type AgentState,
  type ConversationAction,
  type ConversationState,
} from "../conversation-state";

function run(state: ConversationState, ...actions: ConversationAction[]) {
  return actions.reduce(conversationReducer, state);
}

describe("conversationReducer — local speech flow", () => {
  it("runs a full turn: reply requested, read out, back to the user", () => {
    expect(
      run("listening", { type: "processing" }, { type: "aiSpeaking" }, { type: "listening" })
    ).toBe("listening");
  });

  it("does not start reading a reply once the user paused or chose to end", () => {
    expect(run("paused", { type: "aiSpeaking" })).toBe("paused");
    expect(run("ending", { type: "aiSpeaking" })).toBe("ending");
  });

  it("treats only paused and ending as held by the user", () => {
    const held = (
      ["initializing", "ai_speaking", "listening", "processing", "paused", "ending"] as const
    ).filter(isHeldByUser);
    expect(held).toEqual(["paused", "ending"]);
  });

  it("pauses and resumes", () => {
    expect(run("ai_speaking", { type: "pause" })).toBe("paused");
    expect(run("paused", { type: "resume" })).toBe("listening");
  });

  it("returns to listening when ending is cancelled", () => {
    expect(run("listening", { type: "end" }, { type: "cancelEnd" })).toBe("listening");
  });
});

describe("conversationReducer — realtime agent", () => {
  it.each<[AgentState, ConversationState]>([
    ["speaking", "ai_speaking"],
    ["listening", "listening"],
    ["processing", "processing"],
    ["idle", "listening"],
  ])("follows the agent reporting %s", (agentState, expected) => {
    expect(run("processing", { type: "agent", agentState })).toBe(expected);
  });

  it("stays initializing while the agent is idle before the call is up", () => {
    expect(run("initializing", { type: "agent", agentState: "idle" })).toBe("initializing");
  });

  it("leaves initializing once the agent is live", () => {
    expect(run("initializing", { type: "agent", agentState: "listening" })).toBe("listening");
  });

  it.each<AgentState>(["speaking", "listening", "processing", "idle"])(
    "cannot take a paused call back (agent reports %s)",
    (agentState) => {
      expect(run("paused", { type: "agent", agentState })).toBe("paused");
    }
  );

  it.each<AgentState>(["speaking", "listening", "processing", "idle"])(
    "cannot reopen a call the user is ending (agent reports %s)",
    (agentState) => {
      expect(run("ending", { type: "agent", agentState })).toBe("ending");
    }
  );

  it("treats agent audio as speaking, and silence as the user's turn", () => {
    expect(run("listening", { type: "agentAudio", speaking: true })).toBe("ai_speaking");
    expect(run("ai_speaking", { type: "agentAudio", speaking: false })).toBe("listening");
  });

  it("ignores silence when the agent was not speaking", () => {
    expect(run("processing", { type: "agentAudio", speaking: false })).toBe("processing");
  });

  it("ignores agent audio while paused or ending", () => {
    expect(run("paused", { type: "agentAudio", speaking: true })).toBe("paused");
    expect(run("ending", { type: "agentAudio", speaking: true })).toBe("ending");
  });
});
