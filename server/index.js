import "dotenv/config";
import cors from "cors";
import express from "express";
import { createClient } from "@supabase/supabase-js";
import { AccessToken, RoomServiceClient, TrackSource } from "livekit-server-sdk";
import { randomUUID } from "node:crypto";
import { debugPython, languageCatalog, runCode } from "./codeRunner.js";
import { registerResultRoutes } from "./resultRoutes.js";
import { registerExamOfficeRoutes } from "./examOfficeRoutes.js";
import { registerAiRoutes } from "./aiRoutes.js";
import { registerErpRoutes } from "./erpRoutes.js";
import {
  createWorkspaceProject,
  deleteWorkspaceProject,
  getReview,
  getWorkspaceProject,
  listReviews,
  listWorkspaceProjects,
  reviewWorkspaceProject,
  shareWorkspaceProject,
  submitWorkspaceProject,
  updateWorkspaceProject,
} from "./codeWorkspaces.js";
import {
  createProject,
  getProject,
  listNotifications,
  listProjects,
  markNotifications,
  reviewSubmission,
  saveWorkspace,
  submitProject,
  updateProject,
} from "./codeProjects.js";

const app = express();
const port = Number(process.env.PORT || 8787);
const allowedOrigins = (process.env.APP_ORIGIN || "http://localhost:5173,http://127.0.0.1:5173")
  .split(",").map((origin) => origin.trim()).filter(Boolean);

app.disable("x-powered-by");
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error("Origin is not allowed."));
  },
  methods: ["GET", "POST", "DELETE"],
  allowedHeaders: ["Authorization", "Content-Type"],
}));
app.use(express.json({ limit: "8mb" }));

const requiredSupabaseConfig = [
  "SUPABASE_URL",
  "SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
];
const requiredLiveKitConfig = [
  "LIVEKIT_SERVER_URL",
  "LIVEKIT_PUBLIC_URL",
  "LIVEKIT_API_KEY",
  "LIVEKIT_API_SECRET",
];
const supabaseConfigured = requiredSupabaseConfig.every((key) => process.env[key]);
const integrationConfigured = supabaseConfigured && requiredLiveKitConfig.every((key) => process.env[key]);

let authClient;
let database;
let roomService;
if (supabaseConfigured) {
  authClient = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  database = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
if (integrationConfigured) {
  roomService = new RoomServiceClient(
    process.env.LIVEKIT_SERVER_URL,
    process.env.LIVEKIT_API_KEY,
    process.env.LIVEKIT_API_SECRET,
  );
}

function requireIntegration(_req, res, next) {
  if (!integrationConfigured) return res.status(503).json({ error: "LiveKit and Supabase server settings are incomplete." });
  return next();
}

function requireSupabaseIntegration(_req, res, next) {
  if (!supabaseConfigured) return res.status(503).json({ error: "Supabase server settings are incomplete." });
  return next();
}

async function authenticate(req, res, next) {
  const match = req.get("authorization")?.match(/^Bearer\s+(.+)$/i);
  if (!match) return res.status(401).json({ error: "Sign in to continue." });
  try {
    const { data, error } = await authClient.auth.getUser(match[1]);
    if (error || !data.user) return res.status(401).json({ error: "Your session is invalid or expired. Sign in again." });
    req.user = data.user;
    return next();
  } catch (error) {
    console.error("Supabase token verification failed.", error);
    return res.status(503).json({ error: "Authentication could not be verified right now." });
  }
}

function userRole(user) {
  const role = user.app_metadata?.role;
  return typeof role === "string" ? role.toLowerCase() : "";
}

function userClassIds(user) {
  const ids = user.app_metadata?.class_ids;
  return Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : [];
}

function mayAccessSession(user, meeting) {
  const role = userRole(user);
  return (role === "teacher" && meeting.host_user_id === user.id)
    || (role === "student" && userClassIds(user).includes(meeting.class_id));
}

function meetingResponse(row, user) {
  return {
    id: row.id,
    hostIdentity: row.host_user_id,
    classId: row.class_id,
    className: row.class_name,
    subject: row.subject,
    status: row.status,
    scheduledAt: row.scheduled_at,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    createdAt: row.created_at,
    provider: "livekit",
    isHost: row.host_user_id === user?.id,
  };
}

async function loadMeeting(id) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return null;
  const { data, error } = await database
    .from("classroom_sessions")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function provisionRoom(meeting) {
  const rooms = await roomService.listRooms([meeting.livekit_room_name]);
  if (rooms.some((room) => room.name === meeting.livekit_room_name)) return;
  await roomService.createRoom({
    name: meeting.livekit_room_name,
    emptyTimeout: 300,
    maxParticipants: 101,
    metadata: JSON.stringify({ classroomId: meeting.id, classId: meeting.class_id }),
  });
}

async function setParticipantMicrophone(roomName, identity, enabled) {
  const participant = await roomService.getParticipant(roomName, identity);
  const sources = [TrackSource.CAMERA];
  if (enabled) sources.push(TrackSource.MICROPHONE);
  await roomService.updateParticipant(roomName, identity, {
    permission: {
      canSubscribe: true,
      canPublish: true,
      canPublishData: true,
      canPublishSources: sources,
    },
  });
  const microphoneTracks = participant.tracks.filter((track) => track.source === TrackSource.MICROPHONE);
  await Promise.all(microphoneTracks.map((track) => roomService.mutePublishedTrack(
    roomName,
    identity,
    track.sid,
    !enabled,
  )));
}

async function validateStudentInClass(identity, classId) {
  const targetUser = await database.auth.admin.getUserById(identity);
  return !targetUser.error
    && targetUser.data.user
    && userRole(targetUser.data.user) === "student"
    && userClassIds(targetUser.data.user).includes(classId);
}

async function participantIsConnected(roomName, identity) {
  const participants = await roomService.listParticipants(roomName);
  return participants.some((participant) => participant.identity === identity);
}

function validDocument(document) {
  if (document == null) return true;
  if (typeof document !== "object" || Array.isArray(document) || typeof document.pages !== "object" || Array.isArray(document.pages)) return false;
  if (!Number.isInteger(document.pageCount) || document.pageCount < 1 || document.pageCount > 200) return false;
  return Object.values(document.pages).every((page) => page === ""
    || (typeof page === "string" && page.length <= 6_000_000 && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(page)));
}

function documentHasContent(document) {
  return Boolean(document && Object.values(document.pages || {}).some((page) => page.length > 100));
}

function normalizeQuestions(questions) {
  if (!Array.isArray(questions) || questions.length < 1 || questions.length > 30) return null;
  const ids = new Set();
  const normalized = [];
  for (const question of questions) {
    if (!question || typeof question.id !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(question.id) || ids.has(question.id)) return null;
    if (typeof question.text !== "string" || question.text.length > 12000 || !validDocument(question.promptDocument)) return null;
    const maxPoints = Number(question.maxPoints);
    if (!Number.isFinite(maxPoints) || maxPoints < 0 || maxPoints > 10000) return null;
    if (!question.text.trim() && !documentHasContent(question.promptDocument)) return null;
    ids.add(question.id);
    normalized.push({
      id: question.id,
      text: question.text.trim(),
      maxPoints,
      promptDocument: question.promptDocument || null,
    });
  }
  return normalized;
}

function studentDisplayName(user) {
  return user.user_metadata?.display_name || user.user_metadata?.full_name || user.email || "Student";
}

async function ensureAssignmentSubmission(assignment, user) {
  const { error } = await database.from("assignment_submissions").upsert({
    assignment_id: assignment.id,
    student_user_id: user.id,
    student_display_name: studentDisplayName(user),
  }, {
    onConflict: "assignment_id,student_user_id",
    ignoreDuplicates: true,
  });
  if (error) throw error;
}

async function createStudentAssignmentCopies(assignment) {
  const rows = [];
  const pageSize = 1000;
  for (let page = 1; ; page += 1) {
    const { data, error } = await database.auth.admin.listUsers({ page, perPage: pageSize });
    if (error) throw error;
    const users = data.users || [];
    rows.push(...users
      .filter((user) => userRole(user) === "student" && userClassIds(user).includes(assignment.class_id))
      .map((user) => ({
        assignment_id: assignment.id,
        student_user_id: user.id,
        student_display_name: studentDisplayName(user),
      })));
    if (users.length < pageSize) break;
  }
  for (let start = 0; start < rows.length; start += 250) {
    const { error } = await database.from("assignment_submissions").upsert(rows.slice(start, start + 250), {
      onConflict: "assignment_id,student_user_id",
      ignoreDuplicates: true,
    });
    if (error) throw error;
  }
}

function studentSubmissionResponse(submission) {
  if (!submission) return null;
  const visibleResults = submission.results_published;
  return {
    id: submission.id,
    status: submission.status,
    answers: submission.answers || {},
    submittedAt: submission.submitted_at,
    resultsPublished: visibleResults,
    score: visibleResults ? submission.score : null,
    grades: visibleResults ? submission.grades || {} : {},
    teacherFeedback: visibleResults ? submission.teacher_feedback : "",
    updatedAt: submission.updated_at,
  };
}

async function loadAccessibleAssignment(id, user) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return null;
  const { data: assignment, error } = await database.from("assignments")
    .select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!assignment) return null;
  const role = userRole(user);
  if (role === "teacher" && assignment.teacher_user_id === user.id) return assignment;
  if (role === "student"
    && assignment.status === "published"
    && userClassIds(user).includes(assignment.class_id)) return assignment;
  return null;
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, liveClassroomConfigured: integrationConfigured });
});

app.use("/api/classrooms", requireIntegration, authenticate);

app.get("/api/classrooms", async (req, res, next) => {
  try {
    const role = userRole(req.user);
    const activeStatus = ["scheduled", "live"];
    if (role === "teacher") {
      const hosted = await database.from("classroom_sessions").select("*")
        .eq("host_user_id", req.user.id).in("status", activeStatus);
      if (hosted.error) throw hosted.error;
      return res.json({ meetings: hosted.data.map((row) => meetingResponse(row, req.user)) });
    }
    if (role !== "student") return res.status(403).json({ error: "Only teachers and enrolled students can access classrooms." });
    const classIds = userClassIds(req.user);
    if (!classIds.length) return res.json({ meetings: [] });
    const { data, error } = await database.from("classroom_sessions").select("*")
      .in("class_id", classIds).in("status", activeStatus).order("created_at", { ascending: false }).limit(25);
    if (error) throw error;
    return res.json({ meetings: data.map((row) => meetingResponse(row, req.user)) });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/classrooms", async (req, res, next) => {
  try {
    const { classId, className, subject, scheduledAt, startNow } = req.body || {};
    if (userRole(req.user) !== "teacher") return res.status(403).json({ error: "Only an authenticated teacher can create a class." });
    if (typeof startNow !== "boolean" || typeof classId !== "string") {
      return res.status(400).json({ error: "Provide a class selection and a valid start or schedule choice." });
    }
    if (!userClassIds(req.user).includes(classId)) return res.status(403).json({ error: "You are not assigned to this class." });
    if (typeof className !== "string" || className.length > 100 || typeof subject !== "string" || subject.trim().length < 1 || subject.length > 120) {
      return res.status(400).json({ error: "Provide a valid class name and subject." });
    }
    let scheduledDate = null;
    if (!startNow) {
      scheduledDate = new Date(scheduledAt);
      if (!scheduledAt || Number.isNaN(scheduledDate.getTime()) || scheduledDate <= new Date()) {
        return res.status(400).json({ error: "Choose a future date and time for the scheduled class." });
      }
    }
    const id = randomUUID();
    const row = {
      id,
      host_user_id: req.user.id,
      class_id: classId,
      class_name: className,
      subject: subject.trim(),
      livekit_room_name: `rakini-${id}`,
      status: startNow ? "live" : "scheduled",
      scheduled_at: scheduledDate?.toISOString() || null,
      started_at: startNow ? new Date().toISOString() : null,
    };
    const { data, error } = await database.from("classroom_sessions").insert(row).select("*").single();
    if (error) throw error;
    if (startNow) {
      try {
        await provisionRoom(data);
      } catch (roomError) {
        const { error: rollbackError } = await database.from("classroom_sessions").delete().eq("id", id);
        if (rollbackError) console.error("Could not remove the failed classroom record.", rollbackError);
        throw roomError;
      }
    }
    return res.status(201).json({ meeting: meetingResponse(data, req.user) });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/classrooms/:id", async (req, res, next) => {
  try {
    const meeting = await loadMeeting(req.params.id);
    if (!meeting) return res.status(404).json({ error: "This classroom link is not available." });
    if (!mayAccessSession(req.user, meeting)) return res.status(403).json({ error: "You are not enrolled in this class." });
    return res.json({ meeting: meetingResponse(meeting, req.user) });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/classrooms/:id/start", async (req, res, next) => {
  try {
    const meeting = await loadMeeting(req.params.id);
    if (!meeting) return res.status(404).json({ error: "This classroom was not found." });
    if (userRole(req.user) !== "teacher" || meeting.host_user_id !== req.user.id) {
      return res.status(403).json({ error: "Only the meeting's teacher can start it." });
    }
    if (meeting.status !== "scheduled") return res.status(409).json({ error: "This classroom is not scheduled." });
    await provisionRoom(meeting);
    const { data, error } = await database.from("classroom_sessions")
      .update({ status: "live", started_at: new Date().toISOString() })
      .eq("id", meeting.id).select("*").single();
    if (error) throw error;
    return res.json({ meeting: meetingResponse(data, req.user) });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/classrooms/:id/token", async (req, res, next) => {
  try {
    const meeting = await loadMeeting(req.params.id);
    if (!meeting) return res.status(404).json({ error: "This classroom was not found." });
    if (!mayAccessSession(req.user, meeting)) return res.status(403).json({ error: "You are not enrolled in this class." });
    if (meeting.status !== "live") return res.status(409).json({ error: "The teacher has not started this class." });
    const teacher = userRole(req.user) === "teacher" && meeting.host_user_id === req.user.id;
    const displayName = req.user.user_metadata?.display_name || req.user.user_metadata?.full_name || req.user.email || "Class participant";
    const token = new AccessToken(process.env.LIVEKIT_API_KEY, process.env.LIVEKIT_API_SECRET, {
      identity: req.user.id,
      name: displayName,
      ttl: "3h",
      metadata: JSON.stringify({ role: teacher ? "teacher" : "student" }),
    });
    token.addGrant({
      roomJoin: true,
      room: meeting.livekit_room_name,
      canSubscribe: true,
      canPublish: true,
      ...(!teacher ? { canPublishSources: [TrackSource.CAMERA] } : {}),
      canPublishData: true,
    });
    return res.json({ token: await token.toJwt(), serverUrl: process.env.LIVEKIT_PUBLIC_URL, teacher });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/classrooms/:id/hand", async (req, res, next) => {
  try {
    const meeting = await loadMeeting(req.params.id);
    if (!meeting) return res.status(404).json({ error: "This classroom was not found." });
    if (userRole(req.user) !== "student" || !mayAccessSession(req.user, meeting)) {
      return res.status(403).json({ error: "Only enrolled students can raise a hand." });
    }
    if (meeting.status !== "live") return res.status(409).json({ error: "Hands can only be raised during a live class." });
    await roomService.getParticipant(meeting.livekit_room_name, req.user.id);
    const { data: queueId, error } = await database.rpc("raise_classroom_hand", {
      p_meeting_id: meeting.id,
      p_student_id: req.user.id,
    });
    if (error) throw error;
    return res.status(201).json({ raised: true, queueId });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/classrooms/:id/hand", async (req, res, next) => {
  try {
    const meeting = await loadMeeting(req.params.id);
    if (!meeting) return res.status(404).json({ error: "This classroom was not found." });
    if (userRole(req.user) !== "student" || !mayAccessSession(req.user, meeting)) {
      return res.status(403).json({ error: "Only enrolled students can view their hand status." });
    }
    const { data, error } = await database.from("classroom_hand_queue")
      .select("id").eq("meeting_id", meeting.id).eq("student_user_id", req.user.id).maybeSingle();
    if (error) throw error;
    return res.json({ raised: Boolean(data) });
  } catch (error) {
    return next(error);
  }
});

app.delete("/api/classrooms/:id/hand", async (req, res, next) => {
  try {
    const meeting = await loadMeeting(req.params.id);
    if (!meeting) return res.status(404).json({ error: "This classroom was not found." });
    if (userRole(req.user) !== "student" || !mayAccessSession(req.user, meeting)) {
      return res.status(403).json({ error: "Only enrolled students can lower their hand." });
    }
    if (meeting.status !== "live") return res.status(409).json({ error: "Hands can only be lowered during a live class." });
    if (await participantIsConnected(meeting.livekit_room_name, req.user.id)) {
      await setParticipantMicrophone(meeting.livekit_room_name, req.user.id, false);
    }
    const { error } = await database.rpc("lower_classroom_hand", {
      p_meeting_id: meeting.id,
      p_student_id: req.user.id,
    });
    if (error) throw error;
    return res.json({ raised: false });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/classrooms/:id/speaking-queue", async (req, res, next) => {
  try {
    const meeting = await loadMeeting(req.params.id);
    if (!meeting) return res.status(404).json({ error: "This classroom was not found." });
    if (userRole(req.user) !== "teacher" || meeting.host_user_id !== req.user.id) {
      return res.status(403).json({ error: "Only the host can view the speaking queue." });
    }
    if (meeting.status !== "live") return res.status(409).json({ error: "The speaking queue is only available during a live class." });
    const [queueResult, speakerResult, liveParticipants] = await Promise.all([
      database.from("classroom_hand_queue").select("student_user_id,raised_at,id").eq("meeting_id", meeting.id).order("id"),
      database.from("classroom_speaker_state").select("active_student_id").eq("meeting_id", meeting.id).maybeSingle(),
      roomService.listParticipants(meeting.livekit_room_name),
    ]);
    if (queueResult.error) throw queueResult.error;
    if (speakerResult.error) throw speakerResult.error;
    const connectedIds = new Set(liveParticipants.map((participant) => participant.identity));
    const queued = queueResult.data.filter((entry) => connectedIds.has(entry.student_user_id));
    const staleEntries = queueResult.data.filter((entry) => !connectedIds.has(entry.student_user_id));
    const staleResults = await Promise.all(staleEntries.map((entry) => database.rpc("lower_classroom_hand", {
      p_meeting_id: meeting.id,
      p_student_id: entry.student_user_id,
    })));
    const staleError = staleResults.find((result) => result.error)?.error;
    if (staleError) throw staleError;
    let activeSpeakerId = speakerResult.data?.active_student_id || null;
    if (activeSpeakerId && !connectedIds.has(activeSpeakerId)) {
      const { error } = await database.rpc("lower_classroom_hand", {
        p_meeting_id: meeting.id,
        p_student_id: activeSpeakerId,
      });
      if (error) throw error;
      activeSpeakerId = null;
    }
    return res.json({
      queue: queued.map(({ student_user_id, raised_at }) => ({ studentId: student_user_id, raisedAt: raised_at })),
      activeSpeakerId,
    });
  } catch (error) {
    return next(error);
  }
});

app.delete("/api/classrooms/:id/participants/:identity/hand", async (req, res, next) => {
  try {
    const meeting = await loadMeeting(req.params.id);
    if (!meeting) return res.status(404).json({ error: "This classroom was not found." });
    if (userRole(req.user) !== "teacher" || meeting.host_user_id !== req.user.id) {
      return res.status(403).json({ error: "Only the host can dismiss a raised hand." });
    }
    if (meeting.status !== "live") return res.status(409).json({ error: "Hands can only be dismissed during a live class." });
    if (!await validateStudentInClass(req.params.identity, meeting.class_id)) {
      return res.status(404).json({ error: "The participant is not enrolled in this class." });
    }
    if (await participantIsConnected(meeting.livekit_room_name, req.params.identity)) {
      await setParticipantMicrophone(meeting.livekit_room_name, req.params.identity, false);
    }
    const { error } = await database.rpc("lower_classroom_hand", {
      p_meeting_id: meeting.id,
      p_student_id: req.params.identity,
    });
    if (error) throw error;
    return res.json({ dismissed: true });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/classrooms/:id/speakers/:identity", async (req, res, next) => {
  try {
    const meeting = await loadMeeting(req.params.id);
    if (!meeting) return res.status(404).json({ error: "This classroom was not found." });
    if (userRole(req.user) !== "teacher" || meeting.host_user_id !== req.user.id) {
      return res.status(403).json({ error: "Only the host can approve a student to speak." });
    }
    if (meeting.status !== "live") return res.status(409).json({ error: "Speaking permission is only available during a live class." });
    if (!await validateStudentInClass(req.params.identity, meeting.class_id)) {
      return res.status(404).json({ error: "The participant is not enrolled in this class." });
    }
    await roomService.getParticipant(meeting.livekit_room_name, req.params.identity);
    const { error: grantError } = await database.rpc("grant_classroom_speaker", {
      p_meeting_id: meeting.id,
      p_student_id: req.params.identity,
    });
    if (grantError) return res.status(409).json({ error: "Only the first student in the raised-hand queue can speak, and only one student can speak at a time." });
    try {
      await setParticipantMicrophone(meeting.livekit_room_name, req.params.identity, true);
    } catch (permissionError) {
      try {
        await setParticipantMicrophone(meeting.livekit_room_name, req.params.identity, false);
      } catch (revokeError) {
        console.error("Could not revoke microphone access after a failed speaking grant.", revokeError);
      }
      const { error: rollbackError } = await database.rpc("lower_classroom_hand", {
        p_meeting_id: meeting.id,
        p_student_id: req.params.identity,
      });
      if (rollbackError) console.error("Could not release the failed speaking grant.", rollbackError);
      throw permissionError;
    }
    return res.json({ activeSpeakerId: req.params.identity });
  } catch (error) {
    return next(error);
  }
});

app.delete("/api/classrooms/:id/speakers/:identity", async (req, res, next) => {
  try {
    const meeting = await loadMeeting(req.params.id);
    if (!meeting) return res.status(404).json({ error: "This classroom was not found." });
    if (userRole(req.user) !== "teacher" || meeting.host_user_id !== req.user.id) {
      return res.status(403).json({ error: "Only the host can end a student's speaking turn." });
    }
    const { data: speakerState, error: stateError } = await database.from("classroom_speaker_state")
      .select("active_student_id").eq("meeting_id", meeting.id).maybeSingle();
    if (stateError) throw stateError;
    if (meeting.status !== "live") return res.status(409).json({ error: "This classroom is no longer live." });
    if (speakerState?.active_student_id !== req.params.identity) {
      return res.status(409).json({ error: "This student does not currently have the speaking turn." });
    }
    if (await participantIsConnected(meeting.livekit_room_name, req.params.identity)) {
      await setParticipantMicrophone(meeting.livekit_room_name, req.params.identity, false);
    }
    const { error } = await database.rpc("lower_classroom_hand", {
      p_meeting_id: meeting.id,
      p_student_id: req.params.identity,
    });
    if (error) throw error;
    return res.json({ activeSpeakerId: null });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/classrooms/:id/end", async (req, res, next) => {
  try {
    const meeting = await loadMeeting(req.params.id);
    if (!meeting) return res.status(404).json({ error: "This classroom was not found." });
    if (userRole(req.user) !== "teacher" || meeting.host_user_id !== req.user.id) {
      return res.status(403).json({ error: "Only the meeting's teacher can end it." });
    }
    const { data, error } = await database.from("classroom_sessions")
      .update({ status: "ended", ended_at: new Date().toISOString() })
      .eq("id", meeting.id).select("*").single();
    if (error) throw error;
    const [queueCleanup, speakerCleanup] = await Promise.all([
      database.from("classroom_hand_queue").delete().eq("meeting_id", meeting.id),
      database.from("classroom_speaker_state").delete().eq("meeting_id", meeting.id),
    ]);
    if (queueCleanup.error) throw queueCleanup.error;
    if (speakerCleanup.error) throw speakerCleanup.error;
    await roomService.deleteRoom(meeting.livekit_room_name);
    return res.json({ meeting: meetingResponse(data, req.user) });
  } catch (error) {
    return next(error);
  }
});

app.use("/api/assignments", requireSupabaseIntegration, authenticate);

app.get("/api/assignments", async (req, res, next) => {
  try {
    const role = userRole(req.user);
    let query = database.from("assignments")
      .select("id,teacher_user_id,class_id,class_name,subject,title,instructions,due_at,status,question_count,created_at,updated_at");
    if (role === "teacher") {
      query = query.eq("teacher_user_id", req.user.id);
    } else if (role === "student") {
      const classIds = userClassIds(req.user);
      if (!classIds.length) return res.json({ assignments: [] });
      query = query.eq("status", "published").in("class_id", classIds);
    } else {
      return res.status(403).json({ error: "Only teachers and students can access assignments." });
    }
    const { data: assignments, error } = await query.order("created_at", { ascending: false }).limit(100);
    if (error) throw error;
    if (!assignments.length) return res.json({ assignments: [] });

    if (role === "student") {
      const { error: copyError } = await database.from("assignment_submissions").upsert(assignments.map((assignment) => ({
        assignment_id: assignment.id,
        student_user_id: req.user.id,
        student_display_name: studentDisplayName(req.user),
      })), {
        onConflict: "assignment_id,student_user_id",
        ignoreDuplicates: true,
      });
      if (copyError) throw copyError;
    }

    let submissionQuery = database.from("assignment_submissions")
      .select("assignment_id,student_user_id,status,score,results_published");
    if (role === "student") submissionQuery = submissionQuery.eq("student_user_id", req.user.id);
    else submissionQuery = submissionQuery.in("assignment_id", assignments.map((assignment) => assignment.id));
    const { data: submissions, error: submissionError } = await submissionQuery;
    if (submissionError) throw submissionError;

    const summaries = new Map();
    for (const submission of submissions) {
      const current = summaries.get(submission.assignment_id) || { submitted: 0, reviewed: 0 };
      if (submission.status !== "draft") current.submitted += 1;
      if (submission.status === "graded") current.reviewed += 1;
      summaries.set(submission.assignment_id, current);
    }
    return res.json({
      assignments: assignments.map((assignment) => ({
        ...assignment,
        questionCount: assignment.question_count,
        ...(role === "student" ? {
          submission: submissions.find((item) => item.assignment_id === assignment.id)
            ? {
              status: submissions.find((item) => item.assignment_id === assignment.id).status,
              score: submissions.find((item) => item.assignment_id === assignment.id).results_published
                ? submissions.find((item) => item.assignment_id === assignment.id).score
                : null,
              resultsPublished: submissions.find((item) => item.assignment_id === assignment.id).results_published,
            }
            : null,
        } : { submissions: summaries.get(assignment.id) || { submitted: 0, reviewed: 0 } }),
      })),
    });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/assignments", async (req, res, next) => {
  try {
    if (userRole(req.user) !== "teacher") return res.status(403).json({ error: "Only teachers can create assignments." });
    const { title, subject, classId, className, instructions = "", dueAt = null, status = "draft" } = req.body || {};
    const questions = normalizeQuestions(req.body?.questions);
    if (!userClassIds(req.user).includes(classId)) return res.status(403).json({ error: "You are not assigned to this class." });
    if (typeof title !== "string" || !title.trim() || title.length > 180) return res.status(400).json({ error: "Add an assignment title of 180 characters or fewer." });
    if (typeof subject !== "string" || !subject.trim() || subject.length > 120) return res.status(400).json({ error: "Add a subject of 120 characters or fewer." });
    if (typeof className !== "string" || !className.trim() || className.length > 120) return res.status(400).json({ error: "Choose a valid class." });
    if (typeof instructions !== "string" || instructions.length > 5000) return res.status(400).json({ error: "Instructions must be 5,000 characters or fewer." });
    if (!questions) return res.status(400).json({ error: "Add 1–30 questions with unique IDs, prompt text or diagrams, and valid point values." });
    if (!["draft", "published"].includes(status)) return res.status(400).json({ error: "Choose draft or published status." });
    const dueDate = dueAt == null || dueAt === "" ? null : new Date(dueAt);
    if (dueDate && Number.isNaN(dueDate.getTime())) return res.status(400).json({ error: "Enter a valid assignment due date." });

    const { data, error } = await database.from("assignments").insert({
      teacher_user_id: req.user.id,
      class_id: classId,
      class_name: className.trim(),
      subject: subject.trim(),
      title: title.trim(),
      instructions: instructions.trim(),
      due_at: dueDate?.toISOString() || null,
      status: status === "published" ? "draft" : status,
      questions,
      question_count: questions.length,
    }).select("*").single();
    if (error) throw error;
    if (status === "published") {
      await createStudentAssignmentCopies(data);
      const { data: published, error: publishError } = await database.from("assignments")
        .update({ status: "published", updated_at: new Date().toISOString() })
        .eq("id", data.id).select("*").single();
      if (publishError) throw publishError;
      return res.status(201).json({ assignment: published });
    }
    return res.status(201).json({ assignment: data });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/assignments/:id/publish", async (req, res, next) => {
  try {
    if (userRole(req.user) !== "teacher") return res.status(403).json({ error: "Only teachers can publish assignments." });
    const assignment = await loadAccessibleAssignment(req.params.id, req.user);
    if (!assignment || assignment.teacher_user_id !== req.user.id) return res.status(404).json({ error: "This assignment was not found." });
    if (assignment.status === "published") return res.json({ assignment });
    await createStudentAssignmentCopies(assignment);
    const { data, error } = await database.from("assignments")
      .update({ status: "published", updated_at: new Date().toISOString() })
      .eq("id", assignment.id).eq("teacher_user_id", req.user.id).select("*").single();
    if (error) throw error;
    return res.json({ assignment: data });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/assignments/:id", async (req, res, next) => {
  try {
    const assignment = await loadAccessibleAssignment(req.params.id, req.user);
    if (!assignment) return res.status(404).json({ error: "This assignment is not available to your account." });
    if (userRole(req.user) !== "student") return res.json({ assignment });
    await ensureAssignmentSubmission(assignment, req.user);
    const { data: submission, error } = await database.from("assignment_submissions")
      .select("*").eq("assignment_id", assignment.id).eq("student_user_id", req.user.id).single();
    if (error) throw error;
    return res.json({ assignment, submission: studentSubmissionResponse(submission) });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/assignments/:id/submissions", async (req, res, next) => {
  try {
    if (userRole(req.user) !== "teacher") return res.status(403).json({ error: "Only teachers can review submissions." });
    const assignment = await loadAccessibleAssignment(req.params.id, req.user);
    if (!assignment || assignment.teacher_user_id !== req.user.id) return res.status(404).json({ error: "This assignment was not found." });
    const { data, error } = await database.from("assignment_submissions")
      .select("*").eq("assignment_id", assignment.id)
      .order("submitted_at", { ascending: false, nullsFirst: false });
    if (error) throw error;
    return res.json({ submissions: data });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/assignments/:id/submission/answer", async (req, res, next) => {
  try {
    if (userRole(req.user) !== "student") return res.status(403).json({ error: "Only students can write assignment answers." });
    const assignment = await loadAccessibleAssignment(req.params.id, req.user);
    if (!assignment) return res.status(404).json({ error: "This assignment is not available to your account." });
    const { questionId, answerText = "", document = null } = req.body || {};
    if (!assignment.questions.some((question) => question.id === questionId)) return res.status(400).json({ error: "This question does not belong to the assignment." });
    if (typeof answerText !== "string" || answerText.length > 50000 || !validDocument(document)) {
      return res.status(400).json({ error: "The answer is invalid or too large to save." });
    }
    await ensureAssignmentSubmission(assignment, req.user);
    const { data: saved, error } = await database.rpc("save_assignment_answer", {
      p_assignment_id: assignment.id,
      p_student_user_id: req.user.id,
      p_question_id: questionId,
      p_answer: { text: answerText, document, updatedAt: new Date().toISOString() },
    });
    if (error) throw error;
    if (!saved) return res.status(409).json({ error: "Submitted assignments can no longer be edited." });
    return res.json({ saved: true });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/assignments/:id/submit", async (req, res, next) => {
  try {
    if (userRole(req.user) !== "student") return res.status(403).json({ error: "Only students can submit assignments." });
    const assignment = await loadAccessibleAssignment(req.params.id, req.user);
    if (!assignment) return res.status(404).json({ error: "This assignment is not available to your account." });
    await ensureAssignmentSubmission(assignment, req.user);
    const { data: submission, error: loadError } = await database.from("assignment_submissions")
      .select("*").eq("assignment_id", assignment.id).eq("student_user_id", req.user.id).single();
    if (loadError) throw loadError;
    if (submission.status !== "draft") return res.status(409).json({ error: "This assignment has already been submitted." });
    const incomplete = assignment.questions.filter((question) => {
      const answer = submission.answers?.[question.id];
      return !answer || (!answer.text?.trim() && !documentHasContent(answer.document));
    });
    if (incomplete.length) return res.status(400).json({ error: `Answer all ${incomplete.length} remaining question${incomplete.length === 1 ? "" : "s"} before submitting.` });
    const submittedAt = new Date().toISOString();
    const { data, error } = await database.from("assignment_submissions")
      .update({
        status: "submitted",
        submitted_at: submittedAt,
        student_display_name: studentDisplayName(req.user),
        updated_at: submittedAt,
      }).eq("id", submission.id).eq("status", "draft").select("*").maybeSingle();
    if (error) throw error;
    if (!data) return res.status(409).json({ error: "This assignment has already been submitted." });
    return res.json({ submission: studentSubmissionResponse(data) });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/assignments/:id/submissions/:submissionId/grade", async (req, res, next) => {
  try {
    if (userRole(req.user) !== "teacher") return res.status(403).json({ error: "Only teachers can grade assignments." });
    const assignment = await loadAccessibleAssignment(req.params.id, req.user);
    if (!assignment || assignment.teacher_user_id !== req.user.id) return res.status(404).json({ error: "This assignment was not found." });
    const { data: submission, error: loadError } = await database.from("assignment_submissions")
      .select("*").eq("id", req.params.submissionId).eq("assignment_id", assignment.id).maybeSingle();
    if (loadError) throw loadError;
    if (!submission) return res.status(404).json({ error: "This student's submission was not found." });
    if (submission.status === "draft") return res.status(409).json({ error: "This student has not submitted the assignment yet." });

    const { grades: requestedGrades, teacherFeedback = "", publishResults = false } = req.body || {};
    if (!requestedGrades || typeof requestedGrades !== "object" || Array.isArray(requestedGrades)) {
      return res.status(400).json({ error: "Provide marks and feedback for the assignment questions." });
    }
    if (typeof teacherFeedback !== "string" || teacherFeedback.length > 10000) return res.status(400).json({ error: "Overall feedback must be 10,000 characters or fewer." });
    if (typeof publishResults !== "boolean") return res.status(400).json({ error: "Result publication must be true or false." });
    const grades = {};
    for (const [questionId, grade] of Object.entries(requestedGrades)) {
      const question = assignment.questions.find((item) => item.id === questionId);
      if (!question || !grade || typeof grade !== "object") return res.status(400).json({ error: "A grade refers to an unknown question." });
      const score = Number(grade.score);
      if (!Number.isFinite(score) || score < 0 || score > question.maxPoints) {
        return res.status(400).json({ error: `Marks for each question must be between 0 and ${question.maxPoints}.` });
      }
      if (typeof (grade.feedback || "") !== "string" || (grade.feedback || "").length > 5000 || !validDocument(grade.correctionDocument)) {
        return res.status(400).json({ error: "Question feedback or correction is invalid." });
      }
      grades[questionId] = {
        score,
        feedback: grade.feedback || "",
        correctionDocument: grade.correctionDocument || null,
      };
    }
    if (publishResults && assignment.questions.some((question) => !grades[question.id])) {
      return res.status(400).json({ error: "Enter a mark for every question before publishing results." });
    }
    const score = Object.values(grades).reduce((total, grade) => total + grade.score, 0);
    const { data, error } = await database.from("assignment_submissions")
      .update({
        grades,
        teacher_feedback: teacherFeedback.trim(),
        score,
        status: publishResults ? "graded" : "submitted",
        graded_at: publishResults ? new Date().toISOString() : submission.graded_at,
        results_published: Boolean(publishResults),
        updated_at: new Date().toISOString(),
      }).eq("id", submission.id).select("*").single();
    if (error) throw error;
    return res.json({ submission: data });
  } catch (error) {
    return next(error);
  }
});

const codeHits = new Map();
const CODE_RATE_WINDOW_MS = 60_000;
const CODE_RATE_LIMIT = 40;
const CODE_MAX_CONCURRENT = 3;
let codeActive = 0;

function codeRateLimit(req, res, next) {
  const key = req.ip || "unknown";
  const now = Date.now();
  const hits = (codeHits.get(key) || []).filter((stamp) => now - stamp < CODE_RATE_WINDOW_MS);
  if (hits.length >= CODE_RATE_LIMIT) {
    return res.status(429).json({ error: "Too many executions. Wait a minute and try again." });
  }
  hits.push(now);
  codeHits.set(key, hits);
  return next();
}

const resultHits = new Map();
const RESULT_RATE_WINDOW_MS = 60_000;
const RESULT_RATE_LIMIT = 600;

function resultRateLimit(req, res, next) {
  const key = req.ip || "unknown";
  const now = Date.now();
  const hits = (resultHits.get(key) || []).filter((stamp) => now - stamp < RESULT_RATE_WINDOW_MS);
  if (hits.length >= RESULT_RATE_LIMIT) {
    return res.status(429).json({ error: "Too many requests. Try again in a minute." });
  }
  hits.push(now);
  resultHits.set(key, hits);
  return next();
}

function codeSlot(req, res, next) {
  if (codeActive >= CODE_MAX_CONCURRENT) {
    return res.status(429).json({ error: "The code sandbox is busy. Try again in a moment." });
  }
  codeActive += 1;
  res.on("close", () => { codeActive = Math.max(0, codeActive - 1); });
  return next();
}

app.get("/api/code/languages", (_req, res) => {
  res.json({ languages: languageCatalog() });
});

app.post("/api/code/run", codeRateLimit, codeSlot, async (req, res) => {
  try {
    const { language, code, stdin } = req.body || {};
    const result = await runCode({ language, code, stdin });
    return res.json(result);
  } catch (error) {
    return res.status(error.statusCode || 500).json({ error: error.message || "Execution failed." });
  }
});

app.post("/api/code/debug", codeRateLimit, codeSlot, async (req, res) => {
  try {
    const { code } = req.body || {};
    return res.json(await debugPython(code));
  } catch (error) {
    return res.status(error.statusCode || 500).json({ error: error.message || "Debugger failed." });
  }
});


// Institutional roles are a narrower view of the same person: a principal and a
// college administrator both act as an "admin" for results, while the ERP layer
// reads the specific role before it answers a fee or accreditation question.
const INSTITUTIONAL_TO_BASE = {
  student: "student",
  teacher: "teacher",
  hod: "teacher",
  "college-admin": "admin",
  principal: "admin",
  "accreditation-coordinator": "admin",
  management: "admin",
  "super-admin": "admin",
};

function roleFields(rawRole, explicitInstitutional) {
  const cleaned = String(rawRole || "").toLowerCase();
  const institutionalRole = String(explicitInstitutional || "").toLowerCase() || (INSTITUTIONAL_TO_BASE[cleaned] ? cleaned : "");
  return { role: INSTITUTIONAL_TO_BASE[cleaned] || cleaned, institutionalRole: institutionalRole || null };
}

async function resolveResultIdentity(req) {
  const authorization = req.get("authorization");
  if (supabaseConfigured) {
    if (!authorization) {
      const error = new Error("Sign in to continue.");
      error.statusCode = 401;
      throw error;
    }
    const { data, error } = await authClient.auth.getUser(authorization.replace(/^Bearer\s+/i, ""));
    if (error || !data.user) {
      const failure = new Error("Your session is invalid or expired. Sign in again.");
      failure.statusCode = 401;
      throw failure;
    }
    const meta = data.user.app_metadata || {};
    const roles = roleFields(meta.role, meta.institutional_role);
    return {
      userId: data.user.id,
      role: roles.role,
      institutionalRole: roles.institutionalRole,
      name: data.user.email || "Member",
      classIds: Array.isArray(meta.class_ids) ? meta.class_ids : [],
      collegeId: typeof meta.college_id === "string" ? meta.college_id : "default-college",
    };
  }

  // Demo workspaces have no Supabase session, so the browser sends the persona it
  // is showing. Administrators are included because results are released by them.
  const roles = roleFields(req.get("x-rakini-role"), req.get("x-rakini-institutional-role"));
  const userId = req.get("x-rakini-user");
  const collegeId = req.get("x-rakini-college");
  if (!["admin", "teacher", "student"].includes(roles.role) || !userId || !collegeId) {
    const error = new Error("Open the results page from a signed-in workspace.");
    error.statusCode = 401;
    throw error;
  }
  let classIds = [];
  try {
    classIds = JSON.parse(req.get("x-rakini-classes") || "[]");
  } catch {
    classIds = [];
  }
  let name = userId;
  try {
    name = decodeURIComponent(req.get("x-rakini-name") || "") || userId;
  } catch {
    name = userId;
  }
  return {
    userId,
    role: roles.role,
    institutionalRole: roles.institutionalRole,
    name,
    classIds: Array.isArray(classIds) ? classIds.filter((id) => typeof id === "string") : [],
    collegeId,
  };
}

async function resolveCodeIdentity(req) {
  const authorization = req.get("authorization");
  if (supabaseConfigured) {
    if (!authorization) {
      const error = new Error("Sign in to continue.");
      error.statusCode = 401;
      throw error;
    }
    const { data, error } = await authClient.auth.getUser(authorization.replace(/^Bearer\s+/i, ""));
    if (error || !data.user) {
      const failure = new Error("Your session is invalid or expired. Sign in again.");
      failure.statusCode = 401;
      throw failure;
    }
    const meta = data.user.app_metadata || {};
    const roles = roleFields(meta.role, meta.institutional_role);
    return {
      userId: data.user.id,
      role: roles.role,
      institutionalRole: roles.institutionalRole,
      name: data.user.email || "Member",
      classIds: Array.isArray(meta.class_ids) ? meta.class_ids : [],
      collegeId: typeof meta.college_id === "string" ? meta.college_id : "default-college",
    };
  }

  // Demo workspaces have no Supabase session, so the browser sends the persona it
  // is showing. Replace this with Supabase app_metadata before production use.
  const role = (req.get("x-rakini-role") || "").toLowerCase();
  const userId = req.get("x-rakini-user");
  const collegeId = req.get("x-rakini-college");
  if (!["teacher", "student"].includes(role) || !userId || !collegeId) {
    const error = new Error("Open the Code Lab from a teacher or student workspace.");
    error.statusCode = 401;
    throw error;
  }
  let classIds = [];
  try {
    classIds = JSON.parse(req.get("x-rakini-classes") || "[]");
  } catch {
    classIds = [];
  }
  let name = userId;
  try {
    name = decodeURIComponent(req.get("x-rakini-name") || "") || userId;
  } catch {
    name = userId;
  }
  return {
    userId,
    role,
    name,
    classIds: Array.isArray(classIds) ? classIds.filter((id) => typeof id === "string") : [],
    collegeId,
  };
}

function projectRoute(handler) {
  return async (req, res) => {
    try {
      const identity = await resolveCodeIdentity(req);
      return res.json(await handler(identity, req));
    } catch (error) {
      return res.status(error.statusCode || 500).json({ error: error.message || "The project request failed." });
    }
  };
}

registerResultRoutes(app, { resolveIdentity: resolveResultIdentity, rateLimit: resultRateLimit });
registerExamOfficeRoutes(app, { resolveIdentity: resolveResultIdentity, rateLimit: resultRateLimit });

registerAiRoutes(app, { resolveIdentity: resolveResultIdentity, rateLimit: resultRateLimit });

registerErpRoutes(app, { resolveIdentity: resolveResultIdentity, rateLimit: resultRateLimit });

app.get("/api/code/projects", projectRoute((identity) => listProjects(identity)));

app.post("/api/code/projects", projectRoute((identity, req) => createProject(identity, req.body || {})));

app.get("/api/code/projects/:id", projectRoute((identity, req) => getProject(identity, req.params.id)));

app.patch("/api/code/projects/:id", projectRoute((identity, req) => updateProject(identity, req.params.id, req.body || {})));

app.put("/api/code/projects/:id/workspace", projectRoute((identity, req) => saveWorkspace(identity, req.params.id, req.body || {})));

app.post("/api/code/projects/:id/submit", projectRoute((identity, req) => submitProject(identity, req.params.id, req.body || {})));

app.post("/api/code/projects/:id/submissions/:submissionId/review", projectRoute((identity, req) => (
  reviewSubmission(identity, req.params.id, req.params.submissionId, req.body || {})
)));

app.get("/api/code/notifications", projectRoute(async (identity) => ({ notifications: await listNotifications(identity) })));

app.post("/api/code/notifications/read", projectRoute((identity, req) => markNotifications(identity, req.body?.ids)));

app.get("/api/code/workspace/projects", projectRoute((identity) => listWorkspaceProjects(identity)));

app.post("/api/code/workspace/projects", projectRoute((identity, req) => createWorkspaceProject(identity, req.body || {})));

app.get("/api/code/workspace/projects/:id", projectRoute((identity, req) => getWorkspaceProject(identity, req.params.id)));

app.patch("/api/code/workspace/projects/:id", projectRoute((identity, req) => updateWorkspaceProject(identity, req.params.id, req.body || {})));

app.delete("/api/code/workspace/projects/:id", projectRoute((identity, req) => deleteWorkspaceProject(identity, req.params.id)));

app.post("/api/code/workspace/projects/:id/submit", projectRoute((identity, req) => submitWorkspaceProject(identity, req.params.id, req.body || {})));

app.post("/api/code/workspace/projects/:id/share", projectRoute((identity, req) => shareWorkspaceProject(identity, req.params.id, req.body || {})));

app.get("/api/code/workspace/reviews", projectRoute(async (identity) => ({ reviews: await listReviews(identity) })));

app.get("/api/code/workspace/reviews/:id", projectRoute((identity, req) => getReview(identity, req.params.id)));

app.post("/api/code/workspace/reviews/:id/review", projectRoute((identity, req) => reviewWorkspaceProject(identity, req.params.id, req.body || {})));

app.use((error, _req, res, _next) => {
  console.error("Classroom API request failed.", error);
  if (res.headersSent) return;
  return res.status(500).json({ error: "The classroom service could not complete this request." });
});

app.listen(port, () => {
  console.log(`Rakini classroom API listening on http://localhost:${port}`);
  if (!integrationConfigured) console.warn("LiveKit API disabled; configure the server environment to enable real classrooms.");
});
