/**
 * @jest-environment jsdom
 */
import { act, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { VoiceCallView } from "../VoiceCallView";
import type { AgentState } from "../conversation-state";

// Realtime (Inworld) mode, with every media hook stubbed. The agent's
// reported state is driven by the test through `agentState`.
let agentState: AgentState = "idle";
const realtime = {
  connect: jest.fn().mockResolvedValue(undefined),
  disconnect: jest.fn(),
  isConnected: true,
  messages: [],
  agentAudioStream: null,
  sendTextMessage: jest.fn(),
  cancelResponse: jest.fn(),
  muteMic: jest.fn(),
  sendText: jest.fn(),
  interrupt: jest.fn(),
};
jest.mock("@/lib/hooks/useInworldRealtime", () => ({
  useInworldRealtime: () => ({ ...realtime, agentState }),
}));

const speech = {
  transcript: "",
  finalTranscript: "",
  isListening: false,
  isSupported: true,
  error: null,
  startListening: jest.fn(),
  stopListening: jest.fn(),
  resetTranscript: jest.fn(),
};
jest.mock("@/lib/hooks/useSpeechRecognition", () => ({ useSpeechRecognition: () => speech }));

const timer = { elapsed: 0, formatted: "00:00", start: jest.fn(), pause: jest.fn(), reset: jest.fn(), isRunning: true };
jest.mock("@/lib/hooks/useTimer", () => ({ useTimer: () => timer }));

const tts = { speakAsync: jest.fn(), cancel: jest.fn(), isSpeaking: false };
jest.mock("@/lib/hooks/useSpeechSynthesis", () => ({ useSpeechSynthesis: () => tts }));

const visualizer = { analyserData: null, startAnalyser: jest.fn(), stopAnalyser: jest.fn() };
jest.mock("@/lib/hooks/useAudioVisualizer", () => ({ useAudioVisualizer: () => visualizer }));

jest.mock("sonner", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
jest.mock("../VideoArea", () => ({ VideoArea: () => null }));
jest.mock("../TranscriptPanel", () => ({ TranscriptPanel: () => null }));
jest.mock("../NotesPanel", () => ({ NotesPanel: () => null }));
jest.mock("../HintOverlay", () => ({ HintOverlay: () => null }));

const props = {
  selectedCategory: { id: "dsa", label: "DSA", color: "#fff" },
  selectedQuestion: "Two sum",
  level: "mid",
  sessionId: "s1",
  interviewerId: "henry",
  onComplete: jest.fn(),
  onReset: jest.fn(),
};

async function renderCall(initial: AgentState) {
  agentState = initial;
  const view = render(<VoiceCallView {...props} />);
  // Let the async init (camera request, realtime.connect) settle.
  await act(async () => {});
  return {
    agent(next: AgentState) {
      agentState = next;
      view.rerender(<VoiceCallView {...props} />);
    },
  };
}

beforeAll(() => {
  process.env.NEXT_PUBLIC_INWORLD_REALTIME_ENABLED = "true";
  Object.assign(globalThis, { RTCPeerConnection: class {} });
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia: jest.fn().mockRejectedValue(new Error("no camera")) },
  });
});

afterAll(() => {
  delete process.env.NEXT_PUBLIC_INWORLD_REALTIME_ENABLED;
});

beforeEach(() => jest.clearAllMocks());

describe("VoiceCallView — realtime agent vs. ending the session", () => {
  it("follows the agent while the call is live", async () => {
    const call = await renderCall("speaking");
    expect(screen.getByText(/is speaking/)).toBeInTheDocument();

    call.agent("listening");
    expect(screen.getByText("Your turn")).toBeInTheDocument();
  });

  it.each<AgentState>(["listening", "idle", "speaking"])(
    "keeps the call ending, with the mic off, when the agent reports %s",
    async (next) => {
      const call = await renderCall("processing");
      fireEvent.click(screen.getByRole("button", { name: "End Session" }));
      expect(screen.getByRole("heading", { name: "End Session" })).toBeInTheDocument();

      speech.startListening.mockClear();
      call.agent(next);

      expect(screen.queryByText("Your turn")).not.toBeInTheDocument();
      expect(screen.queryByText(/is speaking/)).not.toBeInTheDocument();
      expect(speech.startListening).not.toHaveBeenCalled();
    }
  );

  it("hands the turn back to the user when ending is cancelled", async () => {
    const call = await renderCall("speaking");
    fireEvent.click(screen.getByRole("button", { name: "End Session" }));
    call.agent("idle");

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.getByText("Your turn")).toBeInTheDocument();
    expect(speech.startListening).toHaveBeenCalled();
  });
});
