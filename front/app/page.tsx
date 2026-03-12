"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import {
  LiveKitRoom,
  RoomAudioRenderer,
  useVoiceAssistant,
  BarVisualizer,
  VoiceAssistantControlBar,
  DisconnectButton,
  useRoomContext,
} from "@livekit/components-react";
import { RoomEvent, TranscriptionSegment, Participant } from "livekit-client";
import "@livekit/components-styles";

const BACKEND_URL = "http://localhost:8000";

// ── ────────────────────────────────────────────────────────────────────

type Note = { id: number; content: string; created_at: string };
type Meeting = { id: number; title: string; summary?: string };
type SessionItem = {
  id: number;
  session_id: string;
  meeting_type: string;
  summary: string | null;
  meeting_url: string | null;
  start_datetime: string | null;
  status: string;
  created_at: string;
};

type AppView = "login" | "dashboard" | "room";

// ── ──────────────────────────────────────────────────────────────────

function authHeaders(token: string) {
  return { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
}

function formatDateTime(iso: string | null) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
}

function statusColor(status: string) {
  if (status === "active") return "bg-emerald-500/20 text-emerald-300";
  if (status === "completed") return "bg-zinc-600/40 text-zinc-400";
  return "bg-indigo-500/20 text-indigo-300";
}

// ── ─────────────────────────────────────────────────────────────────────

export default function Home() {
  const [view, setView] = useState<AppView>("login");
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [lkToken, setLkToken] = useState<string | null>(null);
  const [serverUrl, setServerUrl] = useState<string | null>(null);
  const [meetingId, setMeetingId] = useState<number | null>(null);
  const [activeRoom, setActiveRoom] = useState<string>("meeting-room");
  const [activeTitle, setActiveTitle] = useState<string>("");

  // Restore token from localStorage on first load
  useEffect(() => {
    const stored = localStorage.getItem("auth_token");
    if (stored) {
      setAuthToken(stored);
      setView("dashboard");
    } else {
      setView("login");
    }
  }, []);  

  const handleLogin = (token: string) => {
    localStorage.setItem("auth_token", token);
    setAuthToken(token);
    setView("dashboard");
  };

  const handleLogout = () => {
    localStorage.removeItem("auth_token");
    setAuthToken(null);
    setView("login");
  };

  const joinRoom = useCallback(
    async (roomName: string, mid: number | null, title?: string) => {
      if (!authToken) return;
      const res = await fetch(
        `${BACKEND_URL}/token?room=${encodeURIComponent(roomName)}&participant=user`,
        { headers: authHeaders(authToken) }
      );
      if (!res.ok) { handleLogout(); return; }
      const data = await res.json();
      setLkToken(data.token);
      setServerUrl(data.url);
      setActiveRoom(roomName);
      setMeetingId(mid);
      setActiveTitle(title || roomName);
      setView("room");
    },
    [authToken]
  );

  // Don't render until localStorage has been checked
  if (view === "login") return <LoginView onSuccess={handleLogin} />;

  if (view === "room" && lkToken && serverUrl) {
    return (
      <LiveKitRoom
        token={lkToken}
        serverUrl={serverUrl}
        connect={true}
        audio={true}
        video={false}
        className="flex min-h-screen bg-zinc-950"
        onDisconnected={() => {
          setLkToken(null);
          setServerUrl(null);
          setView("dashboard");
        }}
      >
        <RoomAudioRenderer />
        <div className="flex w-full gap-6 p-8">
          <div className="flex flex-1 flex-col items-center justify-center gap-8">
            <RoomUI roomName={activeRoom} title={activeTitle} />
          </div>
          <NotesPanel meetingId={meetingId} onMeetingIdChange={setMeetingId} />
        </div>
      </LiveKitRoom>
    );
  }

  if (!authToken) return null; // still loading from localStorage

  return (
    <DashboardView
      authToken={authToken}
      onJoin={(room, mid, title) => joinRoom(room, mid, title)}
      onLogout={handleLogout}
    />
  );
}

// ── ─────────────────────────────────────────────────────────────────────

function LoginView({ onSuccess }: { onSuccess: (token: string) => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const res = await fetch(`${BACKEND_URL}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    setLoading(false);
    if (!res.ok) { setError("Invalid username or password"); return; }
    const data = await res.json();
    onSuccess(data.token);
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-8 bg-zinc-950">
      <div className="flex flex-col items-center gap-2">
        <h1 className="text-3xl font-semibold text-white">Meeting Intelligence</h1>
        <p className="text-sm text-zinc-500">AI-powered meeting platform</p>
      </div>

      <form
        onSubmit={submit}
        className="flex w-80 flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-6"
      >
        <h2 className="text-sm font-medium text-zinc-300">Sign in</h2>
        <input
          type="text"
          placeholder="Username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          required
          className="rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-2 text-sm text-white placeholder-zinc-500 outline-none focus:border-zinc-400"
        />
        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          className="rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-2 text-sm text-white placeholder-zinc-500 outline-none focus:border-zinc-400"
        />
        {error && <p className="text-xs text-red-400">{error}</p>}
        <button
          type="submit"
          disabled={loading}
          className="rounded-full bg-white px-4 py-2 text-sm font-medium text-zinc-950 transition hover:bg-zinc-200 disabled:opacity-50"
        >
          {loading ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </div>
  );
}

// ── ─────────────────────────────────────────────────────────────────

function DashboardView({
  authToken,
  onJoin,
  onLogout,
}: {
  authToken: string;
  onJoin: (room: string, meetingId: number | null, title?: string) => void;
  onLogout: () => void;
}) {
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [scheduleText, setScheduleText] = useState("");
  const [scheduling, setScheduling] = useState(false);
  const [scheduleResult, setScheduleResult] = useState<string | null>(null);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [manualRoom, setManualRoom] = useState("");
  const [manualMeetingId, setManualMeetingId] = useState("");

  const fetchSessions = useCallback(async () => {
    if (!authToken) return;
    const res = await fetch(`${BACKEND_URL}/sessions`, {
      headers: authHeaders(authToken),
    });
    if (res.status === 401) { onLogout(); return; }
    if (res.ok) setSessions(await res.json());
    setLoading(false);
  }, [authToken, onLogout]);

  useEffect(() => {
    fetchSessions();
    const interval = setInterval(fetchSessions, 15000);
    return () => clearInterval(interval);
  }, [fetchSessions]);

  const submitSchedule = async () => {
    if (!scheduleText.trim()) return;
    setScheduling(true);
    setScheduleResult(null);
    try {
      const res = await fetch(`${BACKEND_URL}/agent/schedule`, {
        method: "POST",
        headers: authHeaders(authToken),
        body: JSON.stringify({ schedule: scheduleText }),
      });
      const data = await res.json();
      setScheduleResult(data.output ?? JSON.stringify(data, null, 2));
      await fetchSessions();
    } catch (e) {
      setScheduleResult("Error contacting the pre-meeting agent.");
    } finally {
      setScheduling(false);
    }
  };

  const upcoming = sessions.filter((s) => s.status !== "completed");
  const completed = sessions.filter((s) => s.status === "completed");

  return (
    <div className="min-h-screen bg-zinc-950 text-white">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-zinc-800 px-8 py-4">
        <h1 className="text-lg font-semibold">Meeting Intelligence</h1>
        <div className="flex items-center gap-4">
          <button
            onClick={() => setScheduleOpen((o) => !o)}
            className="rounded-full bg-indigo-600 px-5 py-2 text-sm font-medium hover:bg-indigo-500 transition"
          >
            + Schedule Meetings
          </button>
          <button
            onClick={onLogout}
            className="rounded-full border border-zinc-700 px-4 py-2 text-sm text-zinc-400 hover:border-zinc-500 hover:text-white transition"
          >
            Sign out
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-8 py-8 flex flex-col gap-8">

        {/* Schedule panel */}
        {scheduleOpen && (
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">
                Send a schedule to the Pre-Meeting Agent
              </h2>
              <button onClick={() => setScheduleOpen(false)} className="text-xs text-zinc-500 hover:text-white">
                ✕ Close
              </button>
            </div>
            <p className="text-xs text-zinc-500">
              Paste your meeting schedule below. The agent will create Meet links, calendar events,
              send confirmations, and register each session here automatically.
            </p>
            <textarea
              value={scheduleText}
              onChange={(e) => setScheduleText(e.target.value)}
              rows={8}
              placeholder={"Example:\nJohn Smith (john@acme.com) — SAP consulting, tomorrow 10:00 AM, 1h\nSarah Lee — Technical interview, March 15 at 2:00 PM"}
              className="rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-3 text-sm text-white placeholder-zinc-500 outline-none focus:border-zinc-500 resize-none"
            />
            <button
              onClick={submitSchedule}
              disabled={scheduling || !scheduleText.trim()}
              className="self-start rounded-full bg-indigo-600 px-6 py-2 text-sm font-medium hover:bg-indigo-500 disabled:opacity-50 transition"
            >
              {scheduling ? "Processing…" : "Submit to Agent"}
            </button>
            {scheduleResult && (
              <pre className="rounded-lg border border-zinc-700 bg-zinc-800 p-4 text-xs text-zinc-300 overflow-auto whitespace-pre-wrap max-h-64">
                {scheduleResult}
              </pre>
            )}
          </div>
        )}

        {/* Manual quick-join */}
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5 flex flex-wrap items-end gap-4">
          <div className="flex flex-col gap-1 flex-1 min-w-32">
            <label className="text-xs text-zinc-500">Room name (optional)</label>
            <input
              value={manualRoom}
              onChange={(e) => setManualRoom(e.target.value)}
              placeholder="meeting-room"
              className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm text-white placeholder-zinc-500 outline-none focus:border-zinc-500"
            />
          </div>
          <div className="flex flex-col gap-1 w-36">
            <label className="text-xs text-zinc-500">Meeting ID (for notes)</label>
            <input
              type="number"
              value={manualMeetingId}
              onChange={(e) => setManualMeetingId(e.target.value)}
              placeholder="e.g. 3"
              className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm text-white placeholder-zinc-500 outline-none focus:border-zinc-500"
            />
          </div>
          <button
            onClick={() =>
              onJoin(manualRoom || "meeting-room", manualMeetingId ? Number(manualMeetingId) : null, manualRoom || "meeting-room")
            }
            className="rounded-full bg-white px-6 py-2 text-sm font-medium text-zinc-950 hover:bg-zinc-200 transition"
          >
            Join Meeting
          </button>
        </div>

        {/* Sessions list */}
        <section>
          <h2 className="mb-4 text-sm font-semibold text-zinc-400 uppercase tracking-wider">
            Upcoming Sessions ({upcoming.length})
          </h2>
          {loading ? (
            <p className="text-sm text-zinc-500">Loading sessions…</p>
          ) : upcoming.length === 0 ? (
            <p className="text-sm text-zinc-500">
              No scheduled sessions yet. Use the pre-meeting agent to schedule meetings.
            </p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {upcoming.map((s) => (
                <SessionCard key={s.id} session={s} onJoin={onJoin} />
              ))}
            </div>
          )}
        </section>

        {completed.length > 0 && (
          <section>
            <h2 className="mb-4 text-sm font-semibold text-zinc-400 uppercase tracking-wider">
              Completed ({completed.length})
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {completed.map((s) => (
                <SessionCard key={s.id} session={s} onJoin={onJoin} />
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

function SessionCard({
  session,
  onJoin,
}: {
  session: SessionItem;
  onJoin: (room: string, meetingId: number | null, title?: string) => void;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
      <div className="flex items-start justify-between gap-2">
        <span className="rounded-full bg-indigo-500/20 px-2.5 py-0.5 text-xs font-medium text-indigo-300 capitalize">
          {session.meeting_type}
        </span>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${statusColor(session.status)}`}>
          {session.status}
        </span>
      </div>

      {session.summary && (
        <p className="text-sm font-medium text-white leading-snug">{session.summary}</p>
      )}

      <p className="text-xs text-zinc-500">{formatDateTime(session.start_datetime)}</p>

      <div className="flex flex-wrap gap-2 pt-1">
        <button
          onClick={() => onJoin(session.session_id, null, session.summary || session.meeting_type)}
          className="rounded-full bg-indigo-600 px-4 py-1.5 text-xs font-medium hover:bg-indigo-500 transition"
        >
          Join Voice Agent
        </button>
        {session.meeting_url && (
          <a
            href={session.meeting_url}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full border border-zinc-700 px-4 py-1.5 text-xs text-zinc-400 hover:border-zinc-500 hover:text-white transition"
          >
            Open Meet ↗
          </a>
        )}
      </div>
    </div>
  );
}

// ── Room UI (voice + transcript) ──────────────────────────────────────────────

function RoomUI({ roomName, title }: { roomName: string; title: string }) {
  const { state, audioTrack } = useVoiceAssistant();
  const room = useRoomContext();
  const [segments, setSegments] = useState<Map<string, { speaker: string; text: string }>>(new Map());
  const transcriptRef = useRef<HTMLDivElement>(null);
  const orderRef = useRef<string[]>([]);

  useEffect(() => {
    const handler = (segs: TranscriptionSegment[], participant: Participant | undefined) => {
      const speaker = participant?.identity?.toLowerCase().includes("agent") ? "Assistant" : "You";
      setSegments((prev) => {
        const next = new Map(prev);
        for (const seg of segs) {
          if (!orderRef.current.includes(seg.id)) orderRef.current.push(seg.id);
          next.set(seg.id, { speaker, text: seg.text });
        }
        return next;
      });
    };
    room.on(RoomEvent.TranscriptionReceived, handler);
    return () => { room.off(RoomEvent.TranscriptionReceived, handler); };
  }, [room]);

  useEffect(() => {
    transcriptRef.current?.scrollTo({ top: transcriptRef.current.scrollHeight, behavior: "smooth" });
  }, [segments]);

  return (
    <div className="flex flex-col items-center gap-6 w-full max-w-md">
      <div className="flex w-full flex-col gap-1">
        <h1 className="text-xl font-semibold text-white truncate">{title || "Meeting Assistant"}</h1>
        <span className="text-xs text-zinc-500 font-mono truncate">{roomName}</span>
      </div>

      <div className="h-20 w-64">
        <BarVisualizer state={state} barCount={20} trackRef={audioTrack} className="h-full w-full" />
      </div>

      <p className="text-sm capitalize text-zinc-400">
        {state === "listening" ? "Listening…" : state === "speaking" ? "Speaking…" : state}
      </p>

      <div
        ref={transcriptRef}
        className="flex w-full flex-col gap-2 overflow-y-auto rounded-xl border border-zinc-800 bg-zinc-900 p-4"
        style={{ maxHeight: "280px" }}
      >
        {segments.size === 0 && (
          <p className="text-xs text-zinc-500">Transcript will appear here…</p>
        )}
        {orderRef.current.map((id) => {
          const line = segments.get(id);
          if (!line) return null;
          return (
            <div key={id} className={`flex flex-col ${line.speaker === "You" ? "items-end" : "items-start"}`}>
              <span className="mb-0.5 text-[10px] text-zinc-500">{line.speaker}</span>
              <span
                className={`max-w-xs rounded-lg px-3 py-1.5 text-xs ${
                  line.speaker === "You" ? "bg-zinc-700 text-zinc-200" : "bg-indigo-900 text-indigo-100"
                }`}
              >
                {line.text}
              </span>
            </div>
          );
        })}
      </div>

      <VoiceAssistantControlBar />
      <DisconnectButton className="rounded-full border border-zinc-700 px-5 py-2 text-sm text-zinc-400 hover:border-zinc-500 hover:text-white">
        End Meeting
      </DisconnectButton>
    </div>
  );
}

// ── ───────────────────────────────────────────────────────────────

function NotesPanel({
  meetingId,
  onMeetingIdChange,
}: {
  meetingId: number | null;
  onMeetingIdChange: (id: number | null) => void;
}) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [summary, setSummary] = useState<string | null>(null);
  const [inputId, setInputId] = useState("");

  useEffect(() => {
    if (!meetingId) { setNotes([]); setSummary(null); return; }
    const fetchNotes = async () => {
      const res = await fetch(`${BACKEND_URL}/meetings/${meetingId}/notes`);
      if (res.ok) setNotes(await res.json());
    };
    fetchNotes();
    const interval = setInterval(fetchNotes, 5000);
    return () => clearInterval(interval);
  }, [meetingId]);

  useEffect(() => {
    if (!meetingId) return;
    const fetchSummary = async () => {
      const res = await fetch(`${BACKEND_URL}/meetings/${meetingId}`);
      if (res.ok) {
        const data: Meeting = await res.json();
        if (data.summary) setSummary(data.summary);
      }
    };
    fetchSummary();
    const interval = setInterval(fetchSummary, 10000);
    return () => clearInterval(interval);
  }, [meetingId]);

  return (
    <div className="flex w-80 flex-col gap-4 overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-white">Live Notes</h2>
        {meetingId && (
          <span className="text-xs text-zinc-500">Meeting #{meetingId}</span>
        )}
      </div>

      {!meetingId && (
        <form
          onSubmit={(e) => { e.preventDefault(); const n = Number(inputId); if (n) onMeetingIdChange(n); }}
          className="flex gap-2"
        >
          <input
            type="number"
            value={inputId}
            onChange={(e) => setInputId(e.target.value)}
            placeholder="Link a Meeting ID"
            className="flex-1 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs text-white placeholder-zinc-500 outline-none focus:border-zinc-500"
          />
          <button
            type="submit"
            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium hover:bg-indigo-500"
          >
            Link
          </button>
        </form>
      )}

      <div className="flex max-h-96 flex-col gap-2 overflow-y-auto">
        {!meetingId && (
          <p className="text-xs text-zinc-500">Link a meeting ID above to see live notes.</p>
        )}
        {meetingId && notes.length === 0 && (
          <p className="text-xs text-zinc-500">Notes will appear here as the meeting progresses…</p>
        )}
        {notes.map((note) => (
          <div key={note.id} className="rounded-lg bg-zinc-800 px-3 py-2 text-xs text-zinc-300">
            {note.content}
          </div>
        ))}
      </div>

      {summary && (
        <>
          <div className="border-t border-zinc-700" />
          <h2 className="text-sm font-semibold text-white">Summary</h2>
          <div className="rounded-lg bg-zinc-800 px-3 py-2 text-xs text-zinc-300 whitespace-pre-wrap">
            {summary}
          </div>
        </>
      )}
    </div>
  );
}

