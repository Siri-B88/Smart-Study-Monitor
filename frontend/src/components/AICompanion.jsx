import FlashcardStudio from "./FlashcardStudio";
import QuizStudio from "./QuizStudio";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useEffect, useRef, useState } from "react";

import {
  Bot,
  Sparkles,
  FileText,
  UploadCloud,
  Trash2,
  Send,
  BookOpen,
  Layers,
  ListChecks,
  ShieldCheck,
  LoaderCircle,
  Brain
} from "lucide-react";

import { apiRequest } from "../services/api";
import "./AICompanion.css";

const API_URL = "http://localhost:8000";

export default function AICompanion({ token }) {

  const [documents, setDocuments] = useState([]);
  const [selected, setSelected] = useState("");
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState([]);

  const [uploading, setUploading] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");
  const [mode, setMode] = useState("question");

  const fileRef = useRef(null);
  const bottomRef = useRef(null);

  const busy = uploading || thinking || deleting;

  // ========================================
  // LOAD SAVED DOCUMENTS
  // ========================================

  async function loadDocuments() {

    try {
      const data = await apiRequest(
        "/ai/documents",
        "GET",
        null,
        token
      );

      setDocuments(data);

    } catch (err) {
      setError(err.message);

    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDocuments();
  }, [token]);

  useEffect(() => {

    bottomRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "nearest"
    });

  }, [messages, thinking]);

  // ========================================
  // UPLOAD DOCUMENT
  // ========================================

  async function uploadDocument(e) {

    const file = e.target.files?.[0];

    if (!file || busy) return;

    setError("");

    if (file.size > 10 * 1024 * 1024) {
      setError("Maximum file size is 10 MB.");
      e.target.value = "";
      return;
    }

    setUploading(true);

    try {

      const formData = new FormData();

      formData.append("file", file);

      const response = await fetch(
        `${API_URL}/ai/documents`,
        {
          method: "POST",

          headers: {
            Authorization: `Bearer ${token}`
          },

          body: formData
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "Document upload failed."
        );
      }

      setSelected(String(data.id));

      await loadDocuments();

      setMessages(previous => [
        ...previous,
        {
          role: "assistant",
          text:
            `${data.filename} is ready!\n\n` +
            `Indexed ${data.chunk_count} passages ` +
            `from ${data.page_count} pages.\n\n` +
            "You can now ask questions from your notes.",

          sources: []
        }
      ]);

    } catch (err) {
      setError(err.message);

    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  // ========================================
  // DELETE DOCUMENT
  // ========================================

  async function deleteDocument(id) {

    if (busy) return;

    const confirmed = window.confirm(
      "Delete this document and its indexed passages?"
    );

    if (!confirmed) return;

    setError("");
    setDeleting(true);

    try {

      await apiRequest(
        `/ai/documents/${id}`,
        "DELETE",
        null,
        token
      );

      if (selected === String(id)) {
        setSelected("");
      }

      setMessages([]);

      await loadDocuments();

    } catch (err) {
      setError(err.message);

    } finally {
      setDeleting(false);
    }
  }

  // ========================================
  // ASK THE RAG MODEL
  // ========================================

  async function askAI(text, chosenMode = mode) {

    if (
      !text.trim() ||
      busy ||
      documents.length === 0
    ) {
      return;
    }

    setError("");
    setThinking(true);
    setQuestion("");

    setMessages(previous => [
      ...previous,
      {
        role: "user",
        text: text.trim(),
        sources: []
      }
    ]);

    try {

      const data = await apiRequest(
        "/ai/ask",
        "POST",
        {
          question: text.trim(),
          mode: chosenMode,

          document_id: selected
            ? Number(selected)
            : null
        },
        token
      );

      setMessages(previous => [
        ...previous,
        {
  role: "assistant",
  text: data.answer,
  sources: data.sources || [],
  mode: data.mode || chosenMode,
  learningData: data.learning_data || null,
  activityId: data.activity_id || null
}
      ]);

    } catch (err) {

      setError(err.message);
      setQuestion(text);

    } finally {
      setThinking(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    askAI(question);
  }

  // ========================================
  // QUICK LEARNING ACTIONS
  // ========================================

  const quickActions = [
    {
      label: "Summarize",
      description: "Understand the main ideas",
      icon: FileText,
      mode: "summary",
      prompt: "Summarize the main ideas in my notes."
    },
    {
      label: "Flashcards",
      description: "Revise important concepts",
      icon: Layers,
      mode: "flashcards",
      prompt: "Create five revision flashcards."
    },
    {
      label: "Practice quiz",
      description: "Test your understanding",
      icon: ListChecks,
      mode: "quiz",
      prompt: "Create five practice questions."
    }
  ];

  // ========================================
  // USER INTERFACE
  // ========================================

  return (

    <div className="curious-mind">

      {/* HERO BANNER */}

      <section className="curious-hero">

        <div>

          <span className="curious-eyebrow">
            <Sparkles size={16} />
            YOUR AI LEARNING SPACE
          </span>

          <h1>The Curious Mind.</h1>

          <p>
            Every question begins a discovery.
            Transform your study notes into a
            personalized learning experience.
          </p>

          <span className="curious-model-label">
            <span className="curious-status-dot" />
            Local AI · Qwen + MiniLM
          </span>

        </div>

        <div className="curious-robot">
          <Sparkles
            className="robot-sparkle"
            size={28}
          />

          <Bot size={100} strokeWidth={1.3} />
        </div>

      </section>

      {/* ERROR MESSAGE */}

      {error && (
        <div className="curious-error" role="alert">
          {error}

          <button
            onClick={() => setError("")}
            aria-label="Dismiss error"
          >
            ×
          </button>
        </div>
      )}

      <div className="curious-workspace">

        {/* DOCUMENT LIBRARY */}

        <aside className="knowledge-panel">

          <h3>
            <BookOpen size={21} />
            My Knowledge
          </h3>

          <p className="knowledge-subtitle">
            A little library of everything
            you are learning.
          </p>

          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.txt"
            onChange={uploadDocument}
            hidden
          />

          <button
            className="knowledge-upload"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
          >

            {uploading ? (
              <LoaderCircle
                size={36}
                className="curious-spin"
              />
            ) : (
              <UploadCloud size={36} />
            )}

            <strong>
              {uploading
                ? "Indexing your notes..."
                : "Upload study notes"}
            </strong>

            <span>PDF or TXT · Maximum 10 MB</span>

          </button>

          <label className="knowledge-label">
            Select knowledge source
          </label>

          <select
            className="knowledge-select"
            value={selected}
            disabled={busy}
            onChange={e => setSelected(e.target.value)}
          >

            <option value="">
              All my documents
            </option>

            {documents.map(document => (
              <option
                key={document.id}
                value={document.id}
              >
                {document.filename}
              </option>
            ))}

          </select>

          <div className="knowledge-heading">
            <h4>Your documents</h4>
            <span>{documents.length}</span>
          </div>

          {loading && (
            <p className="knowledge-empty">
              Loading documents...
            </p>
          )}

          {!loading && documents.length === 0 && (
            <div className="knowledge-empty">
              <BookOpen size={30} />

              <p>
                Your knowledge library is empty.
                Upload your first study document.
              </p>
            </div>
          )}

          {documents.map(document => (

            <div
              className="knowledge-document"
              key={document.id}
            >

              <div className="knowledge-file-icon">
                <FileText size={23} />
              </div>

              <div className="knowledge-file-info">

                <strong>{document.filename}</strong>

                <span>
                  {document.page_count} pages ·{" "}
                  {document.chunk_count} passages
                </span>

              </div>

              <button
                className="knowledge-delete"
                aria-label={`Delete ${document.filename}`}
                disabled={busy}
                onClick={() => deleteDocument(document.id)}
              >
                <Trash2 size={17} />
              </button>

            </div>
          ))}

          <div className="knowledge-privacy">

            <ShieldCheck size={23} />

            <p>
              Your uploaded study materials are
              intended to remain private to your
              student account.
            </p>

          </div>

        </aside>

        {/* CHAT PANEL */}

        <section className="curious-chat">

          <header className="curious-chat-header">

            <div className="curious-avatar">
              <Bot size={27} />
            </div>

            <div>
              <h3>Study Companion</h3>
              <p>Explore your uploaded notes</p>
            </div>

            <button
              className="curious-clear"
              disabled={busy}
              onClick={() => setMessages([])}
            >
              Clear chat
            </button>

          </header>

          {/* QUICK ACTIONS */}

          <div className="curious-actions">

            {quickActions.map(action => {

              const Icon = action.icon;

              return (

                <button
                  key={action.mode}
                  disabled={
                    documents.length === 0 || busy
                  }
                  onClick={() =>
                    askAI(action.prompt, action.mode)
                  }
                >

                  <Icon size={23} />

                  <strong>{action.label}</strong>

                  <small>{action.description}</small>

                </button>
              );
            })}

          </div>

          {/* CHAT MESSAGES */}

          <div className="curious-messages">

            {messages.length === 0 && (

              <div className="curious-welcome">

                <div className="curious-welcome-icon">
                  <Brain size={45} />
                </div>

                <h2>
                  What will you discover today?
                </h2>

                <p>
                  Upload your notes, ask a question
                  and explore new ideas at your own pace.
                </p>

                <span>
                  ✦ Curiosity is where learning begins.
                </span>

              </div>
            )}

            {messages.map((message, index) => (

              <div
                key={index}
                className={`curious-message ${message.role}`}
              >

                {message.role === "assistant" && (
                  <div className="message-avatar">
                    <Bot size={22} />
                  </div>
                )}

                <div
  className={
    `message-content ${
      message.learningData
        ? "learning-message"
        : ""
    }`
  }
>

                  <span className="message-author">
                    {message.role === "assistant"
                      ? "Study Companion"
                      : "You"}
                  </span>

                  <div className="curious-markdown">
  <ReactMarkdown remarkPlugins={[remarkGfm]}>
    {message.text}
  </ReactMarkdown>
</div>
{message.mode === "flashcards" &&
  message.learningData?.cards?.length > 0 && (

    <FlashcardStudio
      cards={message.learningData.cards}
      sources={message.sources}
      activityId={message.activityId}
      token={token}
    />

)}

{message.mode === "quiz" &&
  message.learningData?.questions?.length > 0 && (

    <QuizStudio
      questions={message.learningData.questions}
      sources={message.sources}
      activityId={message.activityId}
      token={token}
    />

)}

                  {/* SOURCE REFERENCES */}

                  {message.sources?.length > 0 && (

                    <details className="curious-sources">

                      <summary>
                        <BookOpen size={16} />

                        Retrieved sources
                        {" "}({message.sources.length})
                      </summary>

                      {message.sources.map(source => (

                        <div
                          className="curious-source"
                          key={source.reference}
                        >

                          <strong>
                            [{source.reference}]{" "}
                            {source.filename}
                          </strong>

                          <span>
                            Page {source.page}
                          </span>

                          <p>{source.excerpt}</p>

                        </div>
                      ))}

                    </details>
                  )}

                </div>

              </div>
            ))}

            {/* THINKING ANIMATION */}

            {thinking && (

              <div
                className="curious-thinking"
                role="status"
              >

                <Bot size={24} />

                <span>Exploring your notes</span>

                <i />
                <i />
                <i />

              </div>
            )}

            <div ref={bottomRef} />

          </div>

          {/* QUESTION INPUT */}

          <form
            className="curious-input-area"
            onSubmit={handleSubmit}
          >

            <div className="curious-mode">

              <label htmlFor="learning-mode">
                Learning mode
              </label>

              <select
                id="learning-mode"
                value={mode}
                disabled={busy}
                onChange={e => setMode(e.target.value)}
              >

                <option value="question">
                  Ask a question
                </option>

                <option value="summary">
                  Summary
                </option>

                <option value="flashcards">
                  Flashcards
                </option>

                <option value="quiz">
                  Practice quiz
                </option>

              </select>

            </div>

            <div className="curious-input-row">

              <textarea
                placeholder={
                  documents.length === 0
                    ? "Upload your notes to begin..."
                    : "Ask something from your notes..."
                }
                value={question}
                maxLength={2000}
                rows={2}
                onChange={e =>
                  setQuestion(e.target.value)
                }
                disabled={
                  busy || documents.length === 0
                }
              />

              <button
                type="submit"
                className="curious-send"
                aria-label="Send question"
                disabled={
                  busy ||
                  !question.trim() ||
                  documents.length === 0
                }
              >

                {thinking ? (
                  <LoaderCircle
                    size={23}
                    className="curious-spin"
                  />
                ) : (
                  <Send size={23} />
                )}

              </button>

            </div>

            <p className="curious-disclaimer">
              AI can make mistakes. Always verify
              answers using your source materials.
            </p>

          </form>

        </section>

      </div>

    </div>
  );
}
