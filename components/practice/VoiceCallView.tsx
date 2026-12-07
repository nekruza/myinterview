"use client";

import { FC, useState, useRef, useEffect, useCallback } from "react";
import { toast } from "sonner";
import { Mic, MicOff, AlertTriangle } from "lucide-react";
import { useTimer } from "@/lib/hooks/useTimer";
import { useSpeechRecognition } from "@/lib/hooks/useSpeechRecognition";
import { useSpeechSynthesis } from "@/lib/hooks/useSpeechSynthesis";
import { useAudioVisualizer } from "@/lib/hooks/useAudioVisualizer";
import { VideoArea } from "./VideoArea";
import { TranscriptPanel } from "./TranscriptPanel";
import { ControlBar } from "./ControlBar";
import { HintOverlay } from "./HintOverlay";
import { NotesPanel } from "./NotesPanel";
import { SessionTimer } from "./SessionTimer";
import type { Message } from "@/lib/practice-data";
import { LEVELS } from "@/lib/practice-data";
import { useInworldRealtime } from "@/lib/hooks/useInworldRealtime";
import { buildInterviewInstructions } from "@/lib/utils/buildInterviewInstructions";
import { getInterviewerById } from "@/lib/interviewers";

interface JobContext {
  mode: "link" | "paste" | "general";
  value: string;
}

interface VoiceCallViewProps {
  selectedCategory: { id: string; label: string; color: string };
  selectedQuestion: string;
  level: string;
  role?: string;
  sessionId: string | null;
  interviewType?: "technical" | "behavioural" | "case";
  jobContext?: JobContext;
  resumeText?: string;
  interviewerId?: string;
  onComplete: (messages: Message[], duration: string) => void;
  onReset: () => void;
}

type ConversationState =
  | "initializing"
  | "ai_speaking"
  | "listening"
  | "processing"
  | "paused"
  | "ending";

export const VoiceCallView: FC<VoiceCallViewProps> = ({
  selectedCategory,
  selectedQuestion,
  level,
  role,
  sessionId,
  interviewType,
  jobContext,
  resumeText,
  interviewerId,
  onComplete,
  onReset,
}) => {
  const interviewer = getInterviewerById(interviewerId);
  const [messages, setMessages] = useState<Message[]>([]);
  const [convState, setConvState] = useState<ConversationState>("initializing");
  const [webcamStream, setWebcamStream] = useState<MediaStream | null>(null);
  const [showCaptions, setShowCaptions] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [currentHint, setCurrentHint] = useState<string | null>(null);
  const [hintLoading, setHintLoading] = useState(false);
  const [showEndModal, setShowEndModal] = useState(false);
  const [micPermission, setMicPermission] = useState<boolean | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [cameraOn, setCameraOn] = useState(true);
  const [autoSend, setAutoSend] = useState(false);

  const timer = useTimer();
  const speech = useSpeechRecognition();
  const tts = useSpeechSynthesis();
  const visualizer = useAudioVisualizer();

  // ── Inworld Realtime ──
  const useRealtime =
    process.env.NEXT_PUBLIC_INWORLD_REALTIME_ENABLED === "true" &&
    typeof RTCPeerConnection !== "undefined";

  const realtime = useInworldRealtime();

  // Ref so cleanup effects always see the live stream regardless of closure capture
  const webcamStreamRef = useRef<MediaStream | null>(null);

  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  const convStateRef = useRef(convState);
  convStateRef.current = convState;

  // Silence detection: when user stops speaking
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastFinalTranscriptRef = useRef("");

  // ── Initialize: request media, start session ──
  useEffect(() => {
    let mounted = true;

    const init = async () => {
      // Mic + camera acquisition. Strategy:
      // - In realtime mode the Inworld SDK acquires its own mic — we MUST NOT call
      //   getUserMedia({audio}) here or the SDK's later call can hit NotReadableError.
      //   We only need the camera for the user pane in that case.
      // - In non-realtime mode we need both: the mic stream powers the visualizer
      //   and Web Speech recognition driver, and the camera is for the user pane.
      let micAcquired = false;
      let audioStream: MediaStream | null = null;

      if (!useRealtime) {
        try {
          audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          setMicPermission(true);
          micAcquired = true;
          if (mounted) {
            webcamStreamRef.current = audioStream;
            visualizer.startAnalyser(audioStream);
          } else {
            audioStream.getTracks().forEach((t) => t.stop());
            audioStream = null;
          }
        } catch (err) {
          const name = (err as DOMException)?.name;
          const msg =
            name === "NotFoundError" || name === "DevicesNotFoundError"
              ? "No microphone detected — plug one in and refresh."
              : name === "NotAllowedError" || name === "PermissionDeniedError"
              ? "Microphone access denied — allow it in your browser settings."
              : name === "NotReadableError"
              ? "Microphone is in use by another app — close it and refresh."
              : "Could not access microphone — please refresh and try again.";
          setMicError(msg);
          setMicPermission((prev) => (prev === true ? true : false));
        }
      } else {
        // Realtime mode: assume mic will be granted by the SDK; let the rest of init proceed.
        setMicPermission(true);
        micAcquired = true;
      }

      // Camera is optional — never fail the flow if it's missing/blocked
      if (micAcquired && mounted) {
        try {
          const videoStream = await navigator.mediaDevices.getUserMedia({ video: true });
          if (!mounted) {
            videoStream.getTracks().forEach((t) => t.stop());
          } else {
            const combined = new MediaStream();
            audioStream?.getAudioTracks().forEach((t) => combined.addTrack(t));
            videoStream.getVideoTracks().forEach((t) => combined.addTrack(t));
            setWebcamStream(combined);
            webcamStreamRef.current = combined;
          }
        } catch {
          // No camera or denied — keep audio-only. UI already handles the no-webcam case.
        }
      }

      // Abort session start if mic was never acquired
      if (!micAcquired || !mounted) return;

      // Start timer
      timer.start();

      if (useRealtime) {
        const instructions = buildInterviewInstructions({
          interviewType: interviewType ?? "technical",
          level,
          category: selectedCategory.id,
          question: selectedQuestion,
          role,
          jobContext,
          resumeText,
        });
        await realtime.connect({
          instructions,
          voice: interviewer.voiceId,
          model: "google-ai-studio/gemini-3.1-flash-lite-preview",
          interviewType: interviewType ?? "technical",
          hybridMode: true,
        });
      } else {
        await sendToAI([
          {
            role: "user",
            content: `[SESSION START] I'm a ${LEVELS.find((l) => l.value === level)?.label} engineer. Please present the practice question and guide me through the session.`,
          },
        ]);
      }
    };

    init();

    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Stream AI response ──
  const sendToAI = useCallback(
    async (msgs: Message[], isHint = false) => {
      if (!isHint) {
        setConvState("processing");
      }

      const assistantPlaceholder: Message = { role: "assistant", content: "" };
      if (!isHint) {
        setMessages((prev) => [...prev, assistantPlaceholder]);
      }

      let fullText = "";

      try {
        const res = await fetch("/api/ai/voice", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: msgs,
            question: selectedQuestion,
            category: selectedCategory.id,
            level,
            role,
            sessionId,
            isHint,
            interviewType,
            jobContext,
            resumeText,
            interviewerName: interviewer.name,
            interviewerTitle: interviewer.title,
          }),
        });

        if (!res.ok || !res.body) throw new Error(`Stream failed: HTTP ${res.status}`);

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        outer: while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            const payload = line.slice(6);
            if (payload === "[DONE]") break outer;

            let parsed: { text?: string; error?: string } | null = null;
            try {
              parsed = JSON.parse(payload);
            } catch {
              // skip malformed JSON chunks
              continue;
            }
            if (parsed?.error) throw new Error(parsed.error);
            if (parsed?.text) {
              fullText += parsed.text;
              if (!isHint) {
                setMessages((prev) => {
                  const updated = [...prev];
                  updated[updated.length - 1] = {
                    role: "assistant",
                    content: updated[updated.length - 1].content + parsed!.text,
                  };
                  return updated;
                });
              }
            }
          }
        }

        if (isHint) {
          return fullText;
        }

        // Speak the response via TTS
        const stateBeforeSpeak = convStateRef.current as ConversationState;
        if (fullText && stateBeforeSpeak !== "ending") {
          setConvState("ai_speaking");
          await speakAndWait(fullText);
          // After AI finishes speaking, start listening
          const stateAfterSpeak = convStateRef.current as ConversationState;
          if (stateAfterSpeak !== "ending" && stateAfterSpeak !== "paused") {
            startListeningToUser();
          }
        } else if (stateBeforeSpeak !== "ending") {
          // Empty response — recover so we don't stay stuck in "processing"
          startListeningToUser();
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "AI error";
        toast.error(msg);
        if (!isHint) {
          setMessages((prev) => prev.slice(0, -1));
        }
        // Try to recover to listening state
        const stateOnError = convStateRef.current as ConversationState;
        if (stateOnError !== "ending") {
          startListeningToUser();
        }
      }

      return fullText;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sessionId, selectedQuestion, selectedCategory.id, level]
  );

  // ── Speak and wait for completion (promise-based) ──
  const speakAndWait = useCallback(
    async (text: string): Promise<void> => {
      // Stop recognition BEFORE TTS to prevent mic picking up AI voice
      speech.stopListening();
      await tts.speakAsync(text, interviewer.voiceId);
    },
    [tts, speech, interviewer.voiceId]
  );

  // ── Start listening to user ──
  const startListeningToUser = useCallback(() => {
    setConvState("listening");
    speech.resetTranscript();
    lastFinalTranscriptRef.current = "";
    speech.startListening();
  }, [speech]);

  // Keep refs for values needed inside silence timeout callback
  const speechRef = useRef(speech);
  speechRef.current = speech;
  const sendToAIRef = useRef(sendToAI);
  sendToAIRef.current = sendToAI;

  // ── Toggle auto-send (clears pending timer when turning off) ──
  const handleToggleAutoSend = useCallback(() => {
    setAutoSend((prev) => {
      if (prev && silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = null;
      }
      return !prev;
    });
  }, []);

  // ── Watch for user finishing speaking (silence detection) ──
  useEffect(() => {
    if (convState !== "listening") return;
    if (!autoSend) return;

    const currentFinal = speech.finalTranscript;

    // When we get new final transcript text, reset silence timer
    if (currentFinal && currentFinal !== lastFinalTranscriptRef.current) {
      lastFinalTranscriptRef.current = currentFinal;

      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current);
      }

      // Wait 2s of silence after last final transcript before sending
      silenceTimerRef.current = setTimeout(() => {
        const latestTranscript = speechRef.current.finalTranscript.trim();
        if (convStateRef.current === "listening" && latestTranscript) {
          speechRef.current.stopListening();
          const userMsg: Message = { role: "user", content: latestTranscript };
          const updatedMsgs = [...messagesRef.current, userMsg];
          setMessages(updatedMsgs);
          sendToAIRef.current(updatedMsgs);
        }
      }, 2000);
    }

    // Only clean up on unmount or when convState leaves "listening"
    // Do NOT clean up when finalTranscript changes (that would kill the timer)
  }, [convState, speech.finalTranscript, autoSend]);

  // Clean up silence timer when leaving listening state
  useEffect(() => {
    if (convState !== "listening" && silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, [convState]);

  // ── Sync Realtime agentState → convState ──
  useEffect(() => {
    if (!useRealtime) return;
    if (realtime.agentState === "speaking") setConvState("ai_speaking");
    else if (realtime.agentState === "listening") setConvState("listening");
    else if (realtime.agentState === "processing") setConvState("processing");
    else if (realtime.agentState === "idle" && convState !== "paused" && convState !== "ending" && convState !== "initializing") {
      setConvState("listening");
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [realtime.agentState, useRealtime]);

  // ── Detect AI speaking from agent audio stream (fallback when datachannel events are missing) ──
  useEffect(() => {
    if (!useRealtime || !realtime.agentAudioStream) return;
    const audioCtx = new AudioContext();
    const source = audioCtx.createMediaStreamSource(realtime.agentAudioStream);
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.5;
    source.connect(analyser);
    const dataArray = new Uint8Array(analyser.frequencyBinCount);
    const THRESHOLD = 15;
    const SILENCE_DELAY = 500; // ms of silence before switching to listening
    let silenceStart = 0;

    let rafId: number;
    const detect = () => {
      analyser.getByteFrequencyData(dataArray);
      let sum = 0;
      for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
      const avg = sum / dataArray.length;
      const isSpeaking = avg > THRESHOLD;
      const now = performance.now();

      if (isSpeaking) {
        silenceStart = 0;
        if (convStateRef.current !== "ai_speaking" && convStateRef.current !== "ending" && convStateRef.current !== "paused") {
          setConvState("ai_speaking");
        }
      } else if (convStateRef.current === "ai_speaking") {
        if (silenceStart === 0) {
          silenceStart = now;
        } else if (now - silenceStart > SILENCE_DELAY) {
          setConvState("listening");
          silenceStart = 0;
        }
      }
      rafId = requestAnimationFrame(detect);
    };
    rafId = requestAnimationFrame(detect);

    return () => {
      cancelAnimationFrame(rafId);
      audioCtx.close();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useRealtime, realtime.agentAudioStream]);

  // ── Hybrid mode: auto-start/stop local STT based on convState ──
  useEffect(() => {
    if (!useRealtime) return;
    if (convState === "listening") {
      speech.resetTranscript();
      speech.startListening();
    } else {
      speech.stopListening();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [convState, useRealtime]);

  // ── Start visualizer with Realtime agent audio ──
  useEffect(() => {
    if (!useRealtime || !realtime.agentAudioStream) return;
    visualizer.startAnalyser(realtime.agentAudioStream);
    return () => visualizer.stopAnalyser();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [realtime.agentAudioStream, useRealtime]);

  // ── Manual send (fallback when silence detection doesn't fire) ──
  const handleManualSend = useCallback(() => {
    const transcript = (speech.finalTranscript + speech.transcript).trim();
    if (!transcript || convStateRef.current !== "listening") return;

    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    speech.stopListening();
    const userMsg: Message = { role: "user", content: transcript };
    const updatedMsgs = [...messagesRef.current, userMsg];
    setMessages(updatedMsgs);
    sendToAI(updatedMsgs);
  }, [speech, sendToAI]);

  // ── Realtime hybrid send: inject local transcript as text message ──
  const handleRealtimeSend = useCallback(() => {
    const text = (speech.finalTranscript + speech.transcript).trim();
    if (!text) return;
    speech.stopListening();
    speech.resetTranscript();
    realtime.sendText(text);
  }, [speech, realtime]);

  // ── Interrupt AI mid-response ──
  const handleInterrupt = useCallback(() => {
    realtime.interrupt();
    const audio = document.getElementById("inworld-agent-audio") as HTMLAudioElement | null;
    if (audio) {
      audio.pause();
    }
  }, [realtime]);

  // ── Hint handler ──
  const handleHint = useCallback(async () => {
    setHintLoading(true);
    try {
      // Use the last AI message as the current question, not the session label
      const msgs = useRealtime ? realtime.messages : messagesRef.current;
      const lastAiMessage = [...msgs].reverse().find((m) => m.role === "assistant")?.content ?? selectedQuestion;

      const res = await fetch("/api/ai/voice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: msgs,
          question: lastAiMessage,
          category: selectedCategory.id,
          level,
          role,
          sessionId,
          isHint: true,
          interviewType,
          jobContext,
          resumeText,
          interviewerName: interviewer.name,
          interviewerTitle: interviewer.title,
        }),
      });
      const { hint, error } = await res.json();
      if (error) throw new Error(error);
      if (hint) setCurrentHint(hint);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Hint failed");
    } finally {
      setHintLoading(false);
    }
  }, [selectedQuestion, selectedCategory.id, level, role, sessionId, interviewType, jobContext, resumeText, useRealtime, realtime]);

  // ── Pause / Resume ──
  const handlePause = useCallback(() => {
    if (convState === "paused") {
      timer.start();
      if (useRealtime) {
        // Set convState directly; STT auto-starts via the convState effect.
        // Note: if a response is still in-flight when pause was pressed, the
        // agentState sync effect will overwrite this back to "ai_speaking".
        setConvState("listening");
      } else {
        startListeningToUser();
      }
    } else {
      setConvState("paused");
      timer.pause();
      if (useRealtime) {
        realtime.cancelResponse();
        // STT auto-stops via convState effect
      } else {
        speech.stopListening();
        tts.cancel();
      }
    }
  }, [convState, timer, speech, tts, startListeningToUser, useRealtime, realtime]);

  // ── Stop / End session ──
  const handleStop = useCallback(() => {
    setConvState("ending");
    timer.pause();
    if (useRealtime) {
      realtime.cancelResponse();
      realtime.muteMic(true);
    } else {
      speech.stopListening();
      tts.cancel();
    }
    setShowEndModal(true);
  }, [timer, speech, tts, useRealtime, realtime]);

  // ── Toggle camera ──
  const handleToggleCamera = useCallback(() => {
    const stream = webcamStreamRef.current;
    if (!stream) return;
    const videoTracks = stream.getVideoTracks();
    if (videoTracks.length === 0) return;
    const enabled = !videoTracks[0].enabled;
    videoTracks.forEach((t) => (t.enabled = enabled));
    setCameraOn(enabled);
  }, []);

  // ── Skip (ask next question) ──
  const handleSkip = useCallback(() => {
    if (useRealtime) {
      realtime.sendTextMessage(
        "Let's move on to the next aspect of this question. What else should I think about?"
      );
    } else {
      speech.stopListening();
      tts.cancel();
      const skipMsg: Message = {
        role: "user",
        content: "Let's move on to the next aspect of this question. What else should I think about?",
      };
      const updated = [...messagesRef.current, skipMsg];
      setMessages(updated);
      sendToAI(updated);
    }
  }, [speech, tts, sendToAI, useRealtime, realtime]);

  // ── Cleanup on unmount ──
  useEffect(() => {
    return () => {
      // Stop all active processes
      speech.stopListening();
      tts.cancel();
      if (useRealtime) {
        realtime.disconnect();
      }
      visualizer.stopAnalyser();
      timer.pause();

      // Clear pending silence detection timer
      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = null;
      }

      // Stop all media tracks so browser camera/mic indicator goes off
      webcamStreamRef.current?.getTracks().forEach((t) => t.stop());
      webcamStreamRef.current = null;

      // Reset refs
      lastFinalTranscriptRef.current = "";

      // Reset state
      setWebcamStream(null);
      setCurrentHint(null);
      setHintLoading(false);
      setConvState("initializing");
      setMessages([]);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Compute caption for video overlay ──
  const captionMessages = useRealtime ? realtime.messages : messages;
  const captionLastMsg = captionMessages[captionMessages.length - 1];
  const captionInterim = convState === "listening"
    ? (speech.finalTranscript + speech.transcript).trim()
    : "";
  const videoCaption = captionInterim
    ? { text: captionInterim, role: "user" as const }
    : captionLastMsg
    ? { text: captionLastMsg.content, role: captionLastMsg.role as "user" | "assistant" }
    : null;

  // ── Browser not supported ──
  if (!useRealtime && !speech.isSupported) {
    return (
      <div className="fixed inset-0 z-50 bg-[#0a1f0e] flex items-center justify-center">
        <div className="text-center max-w-md px-6">
          <AlertTriangle className="w-12 h-12 text-yellow-400 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-white mb-2">
            Browser Not Supported
          </h2>
          <p className="text-white/60 mb-6">
            Voice practice requires the Web Speech API, which is currently only
            supported in Chrome and Edge browsers.
          </p>
          <button
            onClick={onReset}
            className="px-6 py-2.5 rounded-xl font-semibold text-sm bg-[#2dec29] text-[#112715] hover:opacity-90 transition"
          >
            Go Back
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-[#0a1f0e] flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{ background: selectedCategory.color }}
          />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white/50 uppercase tracking-wider">
              {selectedCategory.label}
            </p>
            <p className="text-sm text-white/80 truncate max-w-md">
              {selectedQuestion}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* State indicator */}
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5">
            {convState === "listening" && (
              <>
                <Mic className="w-3.5 h-3.5 text-[#2dec29]" />
                <span className="text-xs text-[#2dec29] font-medium">
                  Your turn
                </span>
              </>
            )}
            {convState === "ai_speaking" && (
              <>
                <span className="w-2 h-2 rounded-full bg-blue-400 animate-pulse" />
                <span className="text-xs text-blue-400 font-medium">
                  {interviewer.name} is speaking
                </span>
              </>
            )}
            {convState === "processing" && (
              <>
                <span className="w-2 h-2 rounded-full bg-yellow-400 animate-pulse" />
                <span className="text-xs text-yellow-400 font-medium">
                  {interviewer.name} is thinking...
                </span>
              </>
            )}
            {convState === "initializing" && (
              <>
                <span className="w-2 h-2 rounded-full bg-white/40 animate-pulse" />
                <span className="text-xs text-white/40 font-medium">
                  Connecting...
                </span>
              </>
            )}
            {convState === "paused" && (
              <>
                <span className="w-2 h-2 rounded-full bg-orange-400" />
                <span className="text-xs text-orange-400 font-medium">
                  Paused
                </span>
              </>
            )}
          </div>

          <SessionTimer formatted={timer.formatted} isRunning={timer.isRunning} />
        </div>
      </div>

      {/* Main content area */}
      <div className="flex-1 flex gap-4 px-4 md:px-6 pb-4 min-h-0 relative" style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}>
        {/* Video + controls column */}
        <div className="flex-1 flex flex-col gap-4 min-w-0 min-h-0 relative">
          {/* Inline mic permission banner */}
          {micPermission === false && (
            <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-red-500/15 border border-red-500/25 mb-1">
              <MicOff className="w-4 h-4 text-red-400 shrink-0" />
              <p className="text-xs text-red-300 flex-1">
                {micError ?? "Microphone access denied — allow it in your browser settings."}
              </p>
              <button
                onClick={() => window.location.reload()}
                className="text-xs text-red-300 underline underline-offset-2 hover:text-red-200 shrink-0"
              >
                Retry
              </button>
            </div>
          )}
          {speech.error && (
            <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-yellow-500/15 border border-yellow-500/25 mb-1">
              <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0" />
              <p className="text-xs text-yellow-300">{speech.error}</p>
            </div>
          )}

          <VideoArea
            webcamStream={webcamStream}
            isAISpeaking={convState === "ai_speaking"}
            isUserSpeaking={convState === "listening" && speech.isListening}
            analyserData={visualizer.analyserData}
            caption={videoCaption}
            interviewer={interviewer}
          />

          {/* Hint overlay (positioned inside video area) */}
          <div className="absolute bottom-20 left-0 right-0 flex justify-center pointer-events-none z-20">
            <div className="pointer-events-auto">
              <HintOverlay
                hint={currentHint}
                onDismiss={() => setCurrentHint(null)}
              />
            </div>
          </div>

          {/* Send button — realtime hybrid mode */}
          {useRealtime && convState === "listening" && (speech.finalTranscript || speech.transcript) && (
            <div className="shrink-0 flex items-center justify-center">
              <button
                onClick={handleRealtimeSend}
                className="flex items-center gap-2 px-5 py-2 rounded-full font-semibold text-sm transition hover:opacity-90 active:scale-95"
                style={{ background: "#2dec29", color: "#112715" }}
              >
                <Mic className="w-4 h-4" />
                Send
              </button>
            </div>
          )}

          {/* Auto-send toggle + manual send button (legacy STT path only) */}
          {convState === "listening" && !useRealtime && (
            <div className="shrink-0 flex items-center justify-center gap-3">
              {/* Auto-send toggle */}
              <button
                onClick={handleToggleAutoSend}
                title={autoSend ? "Auto-send is on — message sends after 2 s of silence. Click to require manual send." : "Auto-send is off — click Send to submit your message. Click to turn auto-send back on."}
                className="flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border transition"
                style={{
                  background: autoSend ? "rgba(45,236,41,0.12)" : "rgba(255,255,255,0.05)",
                  borderColor: autoSend ? "rgba(45,236,41,0.35)" : "rgba(255,255,255,0.15)",
                  color: autoSend ? "#2dec29" : "rgba(255,255,255,0.45)",
                }}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ background: autoSend ? "#2dec29" : "rgba(255,255,255,0.3)" }}
                />
                Auto-send {autoSend ? "on" : "off"}
              </button>

              {/* Manual send — shown when there's transcript */}
              {(speech.finalTranscript || speech.transcript) && (
                <button
                  onClick={handleManualSend}
                  className="flex items-center gap-2 px-5 py-2 rounded-full font-semibold text-sm transition hover:opacity-90 active:scale-95"
                  style={{ background: "#2dec29", color: "#112715" }}
                >
                  <Mic className="w-4 h-4" />
                  Send
                </button>
              )}
            </div>
          )}

          {/* Control bar */}
          <div className="shrink-0 flex justify-center">
            <ControlBar
              onToggleCaptions={() => setShowCaptions((v) => !v)}
              captionsOn={showCaptions}
              onHint={handleHint}
              hintLoading={hintLoading}
              onToggleCamera={handleToggleCamera}
              cameraOn={cameraOn}
              onStop={handleStop}
              onToggleNotes={() => setShowNotes((v) => !v)}
              notesOpen={showNotes}
              onInterrupt={
                useRealtime && convState === "ai_speaking" ? handleInterrupt : undefined
              }
            />
          </div>
        </div>

        {/* Transcript side panel */}
        <TranscriptPanel
          messages={useRealtime ? realtime.messages : messages}
          interimTranscript={
            convState === "listening"
              ? (speech.finalTranscript + speech.transcript).trim()
              : ""
          }
          isActivelyListening={convState === "listening" && !!speech.transcript}
          isVisible={showCaptions}
        />
      </div>

      {/* Notes panel */}
      <NotesPanel isOpen={showNotes} onClose={() => setShowNotes(false)} />

      {/* End session modal */}
      {showEndModal && (
        <div className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm flex items-center justify-center">
          <div className="bg-[#112715] border border-white/10 rounded-3xl p-8 max-w-sm w-full mx-4 shadow-2xl">
            <h3 className="text-lg font-bold text-white mb-2">
              End Session
            </h3>
            <p className="text-sm text-white/60 mb-5">
              Your session will be saved and scored by AI.
            </p>

            <div className="flex gap-3">
              <button
                onClick={() => {
                  setShowEndModal(false);
                  setConvState("listening");
                  timer.start();
                  startListeningToUser();
                }}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium border border-white/20 text-white/60 hover:bg-white/5 transition"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  webcamStreamRef.current?.getTracks().forEach((t) => t.stop());
                  webcamStreamRef.current = null;
                  visualizer.stopAnalyser();
                  if (useRealtime) realtime.disconnect();
                  onComplete(
                    useRealtime ? realtime.messages : messagesRef.current,
                    timer.formatted
                  );
                }}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold transition"
                style={{ background: "#2dec29", color: "#112715" }}
              >
                Complete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
