import React, { useState, useRef, useEffect } from "react";
import axios from "axios";
import { ThumbsUp, ThumbsDown, Copy } from "lucide-react";

type FeedbackValue = "up" | "down";
type FeedbackState = "idle" | "saving" | "saved" | "error";
type ChatMode = "fast" | "thinking";

interface Message {
  id: string;
  sender: "user" | "bot";
  text: string;
  query?: string;
  mode?: ChatMode;
  backendUrl?: string;
  feedback?: FeedbackValue | null;
  feedbackState?: FeedbackState;
}

const createMessageId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

const stripTrailingSlash = (value: string | undefined) =>
  (value ?? "").replace(/\/$/, "");

const modeLabel: Record<ChatMode, string> = {
  fast: "Fast",
  thinking: "Thinking",
};

const modeToBackendModel: Record<ChatMode, "small" | "large"> = {
  fast: "small",
  thinking: "large",
};

const Chat: React.FC = () => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<ChatMode>("fast");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const defaultBackendUrl = stripTrailingSlash(import.meta.env.VITE_BACKEND_URL);
  const backendUrls: Record<ChatMode, string> = {
    fast: stripTrailingSlash(
      import.meta.env.VITE_FAST_BACKEND_URL || defaultBackendUrl,
    ),
    thinking: stripTrailingSlash(
      import.meta.env.VITE_THINKING_BACKEND_URL || defaultBackendUrl,
    ),
  };

  const updateMessage = (
    messageId: string,
    updater: (message: Message) => Message,
  ) => {
    setMessages((prev) =>
      prev.map((message) =>
        message.id === messageId ? updater(message) : message,
      ),
    );
  };

  const sendMessage = async () => {
    const trimmed = input.trim();
    if (!trimmed) return;

    const selectedMode = mode;
    const selectedBackendUrl = backendUrls[selectedMode];
    const requestParams = {
      query: trimmed,
      model: modeToBackendModel[selectedMode],
    };

    setMessages((prev) => [
      ...prev,
      {
        id: createMessageId(),
        sender: "user",
        text: trimmed,
        mode: selectedMode,
      },
    ]);
    setInput("");

    try {
      const res = await axios.get(`${selectedBackendUrl}/chat`, {
        params: requestParams,
      });
      const botReply = res.data.answer || "No response.";
      setMessages((prev) => [
        ...prev,
        {
          id: createMessageId(),
          sender: "bot",
          text: botReply,
          query: trimmed,
          mode: selectedMode,
          backendUrl: selectedBackendUrl,
          feedback: null,
          feedbackState: "idle",
        },
      ]);
    } catch (error) {
      const errorMessage = axios.isAxiosError(error)
        ? error.response?.data?.detail || "Error contacting backend."
        : "Error contacting backend.";

      setMessages((prev) => [
        ...prev,
        {
          id: createMessageId(),
          sender: "bot",
          text: errorMessage,
          query: trimmed,
          mode: selectedMode,
          backendUrl: selectedBackendUrl,
          feedback: null,
          feedbackState: "idle",
        },
      ]);
    }
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleCopy = (text: string) => navigator.clipboard.writeText(text);

  const handleFeedback = async (
    messageId: string,
    feedback: FeedbackValue,
  ) => {
    const targetMessage = messages.find((message) => message.id === messageId);
    if (
      !targetMessage ||
      targetMessage.sender !== "bot" ||
      targetMessage.feedbackState === "saving"
    ) {
      return;
    }

    updateMessage(messageId, (message) => ({
      ...message,
      feedbackState: "saving",
    }));

    try {
      await axios.post(`${targetMessage.backendUrl || defaultBackendUrl}/feedback`, {
        message_id: targetMessage.id,
        feedback,
        user_query: targetMessage.query ?? null,
        answer: targetMessage.text,
      });

      updateMessage(messageId, (message) => ({
        ...message,
        feedback,
        feedbackState: "saved",
      }));
    } catch {
      updateMessage(messageId, (message) => ({
        ...message,
        feedbackState: "error",
      }));
    }
  };

  const feedbackButtonClass = (
    message: Message,
    feedback: FeedbackValue,
    activeClassName: string,
    hoverClassName: string,
  ) => {
    const isSelected = message.feedback === feedback;
    const isDisabled = message.feedbackState === "saving";

    return [
      "transition",
      isSelected ? activeClassName : `text-gray-500 ${hoverClassName}`,
      isDisabled ? "cursor-not-allowed opacity-60" : "",
    ].join(" ");
  };

  return (
    <div className="flex flex-col h-screen bg-[#1a1a1a] text-gray-100">
      {/* Empty state */}
      {messages.length === 0 && (
        <div className="flex-1 flex flex-col items-center justify-center gap-5 px-6">
          <div className="inline-flex rounded-full border border-gray-700 bg-[#222] p-1">
            {(["fast", "thinking"] as const).map((option) => (
              <button
                key={option}
                onClick={() => setMode(option)}
                className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                  mode === option
                    ? "bg-blue-600 text-white shadow"
                    : "text-gray-400 hover:text-gray-200"
                }`}
              >
                {modeLabel[option]}
              </button>
            ))}
          </div>
          <h1 className="text-center text-2xl font-light text-gray-400">
            Ready when you are.
          </h1>
          <p className="text-sm text-gray-500">
            Fast is quicker. Thinking uses the larger model.
          </p>
        </div>
      )}

      {/* Chat messages */}
      {messages.length > 0 && (
        <div className="flex-1 overflow-y-auto px-4 py-6 space-y-6">
          {messages.map((msg) => (
            <div key={msg.id}>
              {msg.sender === "user" ? (
                <div className="flex justify-end">
                  <div className="bg-[#2a2a2a] text-gray-100 rounded-2xl rounded-br-none p-3 max-w-xl shadow-md">
                    <p className="whitespace-pre-wrap leading-relaxed">
                      {msg.text}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex justify-start">
                  <div className="max-w-3xl text-gray-200 leading-relaxed">
                    {msg.mode && (
                      <div className="mb-2">
                        <span className="rounded-full border border-gray-700 bg-[#202020] px-3 py-1 text-xs uppercase tracking-[0.2em] text-gray-400">
                          {modeLabel[msg.mode]}
                        </span>
                      </div>
                    )}
                    <p className="whitespace-pre-wrap">{msg.text}</p>
                    <div className="flex gap-3 mt-2 text-gray-500">
                      <button
                        onClick={() => handleCopy(msg.text)}
                        title="Copy text"
                        className="hover:text-gray-300 transition"
                      >
                        <Copy size={16} />
                      </button>
                      <button
                        onClick={() => handleFeedback(msg.id, "up")}
                        disabled={msg.feedbackState === "saving"}
                        title="Thumbs up"
                        className={feedbackButtonClass(
                          msg,
                          "up",
                          "text-green-400",
                          "hover:text-green-400",
                        )}
                      >
                        <ThumbsUp size={16} />
                      </button>
                      <button
                        onClick={() => handleFeedback(msg.id, "down")}
                        disabled={msg.feedbackState === "saving"}
                        title="Thumbs down"
                        className={feedbackButtonClass(
                          msg,
                          "down",
                          "text-red-400",
                          "hover:text-red-400",
                        )}
                      >
                        <ThumbsDown size={16} />
                      </button>
                    </div>
                    {msg.feedbackState === "saving" && (
                      <p className="mt-2 text-sm text-gray-500">
                        Saving feedback...
                      </p>
                    )}
                    {msg.feedbackState === "saved" && (
                      <p className="mt-2 text-sm text-gray-500">
                        Thanks, feedback saved.
                      </p>
                    )}
                    {msg.feedbackState === "error" && (
                      <p className="mt-2 text-sm text-red-400">
                        Could not save feedback. Please try again.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>
      )}

      {/* Input bar */}
      <div className="sticky bottom-0 w-full border-t border-gray-800 bg-[#2a2a2a] p-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="inline-flex rounded-full border border-gray-700 bg-[#222] p-1">
            {(["fast", "thinking"] as const).map((option) => (
              <button
                key={option}
                onClick={() => setMode(option)}
                className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                  mode === option
                    ? "bg-blue-600 text-white shadow"
                    : "text-gray-400 hover:text-gray-200"
                }`}
              >
                {modeLabel[option]}
              </button>
            ))}
          </div>
          <p className="text-sm text-gray-500">
            {mode === "fast"
              ? "Fast mode responds quicker."
              : "Thinking mode uses the larger model."}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && sendMessage()}
            placeholder={`Ask in ${modeLabel[mode].toLowerCase()} mode...`}
            className="flex-1 rounded-full bg-[#2a2a2a] p-3 text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            onClick={sendMessage}
            className="rounded-full bg-blue-600 px-5 py-3 font-medium text-white hover:bg-blue-500"
          >
            Send
          </button>
        </div>
      </div>
    </div>
  );
};

export default Chat;
