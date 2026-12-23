import { WebSocketServer, WebSocket } from "ws";
import type { Server } from "http";
import { log } from "./index";
import { DNF_TIME, multiplayerWinner, ROOM_PING_MS, ROOM_TIMEOUT_MS, type MultiplayerSetup } from "@shared/multiplayer";
import {
  initDynamicDifficulty,
  generateQuestion,
  updateDynamicDifficulty,
  type DynamicDifficultyState,
  type Difficulty,
} from "@shared/mathEngine";

interface GameRoom {
  hostWs: WebSocket | null;
  guestWs: WebSocket | null;
  hostId: string;
  guestId: string | null;
  hostName: string;
  guestName: string | null;
  hostProgress: number;
  guestProgress: number;
  hostMistakes: number;
  guestMistakes: number;
  hostFinished: boolean;
  guestFinished: boolean;
  hostFinishTime: number | null;
  guestFinishTime: number | null;
  raceStartTime: number | null;
  raceLength: number;
  status: "waiting" | "countdown" | "racing" | "finished";
  // Power-ups state
  powerUpsEnabled: boolean;
  aeroZones: number[];
  hostOvertakeEnergy: number;
  guestOvertakeEnergy: number;
  hostAeroUsedZones: Set<number>;
  guestAeroUsedZones: Set<number>;
  hostOvertakeActive: boolean;
  guestOvertakeActive: boolean;
  hostOvertakeStartTime: number | null;
  guestOvertakeStartTime: number | null;
  hostOvertakeDuration: number;
  guestOvertakeDuration: number;
  // Sector colors for progress bar rendering
  hostSectorColors: string[];
  guestSectorColors: string[];
  // Per-sector best times for F1-style competitive timing
  sectorBestTimes: Array<{ bestTime: number; holder: 'host' | 'guest' } | null>;
  // Server-authoritative dynamic difficulty + shared question bank
  circuitId: string | null;
  operation: string | null;
  isWet: boolean;
  dynamicDifficulty: DynamicDifficultyState | null;
  /** Sparse bank: index = question slot (currentQuestionIndex semantics) */
  questionsBySlot: Array<{ display: string; answer: number } | undefined>;
  hostQuestionIndex: number;
  guestQuestionIndex: number;
  /** Adaptive (default) or locked fixed level for the race */
  difficultyMode: 'adaptive' | 'locked';
  lockedDifficulty: Difficulty;
  guestReady: boolean;
}

const rooms = new Map<string, GameRoom>();
const clientToRoom = new Map<WebSocket, { roomCode: string; playerId: string }>();

export function setupWebSocket(httpServer: Server) {
  // Only claim Multiplayer upgrades. Vite handles its own socket on this server in development.
  const wss = new WebSocketServer({ noServer: true });
  httpServer.on("upgrade", (request, socket, head) => {
    if (request.url?.split("?")[0] !== "/ws") {
      if (process.env.NODE_ENV === "production") socket.destroy();
      return;
    }
    wss.handleUpgrade(request, socket, head, ws => wss.emit("connection", ws, request));
  });

  wss.on("connection", (ws: WebSocket) => {
    log("WebSocket client connected", "ws");
    let heartbeat: ReturnType<typeof setInterval> | undefined;
    let lastSeen = Date.now();
    ws.on("error", () => ws.terminate());

    ws.on("message", (data) => {
      try {
        const message = JSON.parse(data.toString());
        lastSeen = Date.now();
        // An interrupted network can leave both sockets open. Only expect
        // replies from clients that opted in when joining the room.
        if (message.type === "join_room" && message.heartbeat && !heartbeat) {
          heartbeat = setInterval(() => {
            if (Date.now() - lastSeen >= ROOM_TIMEOUT_MS) return ws.terminate();
            if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "ping" }));
          }, ROOM_PING_MS);
        }
        if (message.type === "pong") return;
        handleMessage(ws, message);
      } catch (e) {
        log(`WebSocket message error: ${e}`, "ws");
      }
    });

    ws.on("close", () => {
      clearInterval(heartbeat);
      const clientInfo = clientToRoom.get(ws);
      if (clientInfo) {
        const room = rooms.get(clientInfo.roomCode);
        if (room && (room.hostWs === ws || room.guestWs === ws)) {
          const isHost = room.hostWs === ws;
          if (isHost) {
            room.hostWs = null;
          } else if (room.guestId === clientInfo.playerId) {
            room.guestWs = null;
            room.guestReady = false;
            if (room.status === "waiting") {
              broadcastDifficultySettings(clientInfo.roomCode, room);
            }
          }
          // Once the lights start, the other driver can still finish. Never
          // overwrite a time already recorded before the socket closed.
          const active = room.status === "countdown" || room.status === "racing";
          if (active && isHost && !room.hostFinished) {
            room.hostFinished = true;
            room.hostFinishTime = DNF_TIME;
          } else if (active && !isHost && !room.guestFinished) {
            room.guestFinished = true;
            room.guestFinishTime = DNF_TIME;
          }
          broadcastToRoom(clientInfo.roomCode, {
            type: "player_disconnected", player: isHost ? "host" : "guest",
            dnf: (isHost ? room.hostFinishTime : room.guestFinishTime) === DNF_TIME,
          });
          if (active) finishIfReady(clientInfo.roomCode, room);
        }
        clientToRoom.delete(ws);
      }
      log("WebSocket client disconnected", "ws");
    });
  });

  return wss;
}

function handleMessage(ws: WebSocket, message: any) {
  switch (message.type) {
    case "join_room":
      handleJoinRoom(ws, message);
      break;
    case "set_race_setup":
      handleSetup(ws, message.roomCode, message.setup);
      break;
    case "race_again":
      handleRaceAgain(ws, message.roomCode);
      break;
    case "start_countdown":
      handleStartCountdown(ws, message);
      break;
    case "progress_update":
      handleProgressUpdate(ws, message);
      break;
    case "race_finished":
      handleRaceFinished(ws, message);
      break;
    case "mistake_update":
      handleMistakeUpdate(ws, message);
      break;
    case "toggle_power_ups":
      handleTogglePowerUps(ws, message);
      break;
    case "set_difficulty_settings":
      handleSetDifficultySettings(ws, message);
      break;
    case "set_guest_ready":
      handleSetGuestReady(ws, message);
      break;
    case "energy_update":
      handleEnergyUpdate(ws, message);
      break;
    case "activate_overtake":
      handleActivateOvertake(ws, message);
      break;
    case "deactivate_overtake":
      handleDeactivateOvertake(ws, message);
      break;
    case "activate_aero":
      handleActivateAero(ws, message);
      break;
  }
}

function isDifficulty(v: unknown): v is Difficulty {
  return v === "beginner" || v === "easy" || v === "medium" || v === "hard" || v === "pro";
}

function difficultySettingsPayload(room: GameRoom) {
  return {
    difficultyMode: room.difficultyMode,
    lockedDifficulty: room.lockedDifficulty,
    guestReady: room.guestReady,
  };
}

function broadcastDifficultySettings(roomCode: string, room: GameRoom) {
  broadcastToRoom(roomCode, {
    type: "difficulty_settings",
    ...difficultySettingsPayload(room),
  });
}

function emptyRoomFields(partial: Partial<GameRoom> = {}): Omit<GameRoom, 'hostWs' | 'guestWs' | 'hostId' | 'guestId' | 'hostName' | 'guestName'> & Partial<GameRoom> {
  return {
    hostProgress: 0,
    guestProgress: 0,
    hostMistakes: 0,
    guestMistakes: 0,
    hostFinished: false,
    guestFinished: false,
    hostFinishTime: null,
    guestFinishTime: null,
    raceStartTime: null,
    raceLength: 20,
    status: "waiting",
    powerUpsEnabled: true,
    aeroZones: [],
    hostOvertakeEnergy: 0,
    guestOvertakeEnergy: 0,
    hostAeroUsedZones: new Set(),
    guestAeroUsedZones: new Set(),
    hostOvertakeActive: false,
    guestOvertakeActive: false,
    hostOvertakeStartTime: null,
    guestOvertakeStartTime: null,
    hostOvertakeDuration: 0,
    guestOvertakeDuration: 0,
    hostSectorColors: [],
    guestSectorColors: [],
    sectorBestTimes: [],
    circuitId: null,
    operation: null,
    isWet: false,
    dynamicDifficulty: null,
    questionsBySlot: [],
    hostQuestionIndex: 0,
    guestQuestionIndex: 0,
    difficultyMode: "adaptive",
    lockedDifficulty: "beginner",
    guestReady: false,
    ...partial,
  };
}

function roomSettings(room: GameRoom) {
  return {
    ...difficultySettingsPayload(room),
    circuitId: room.circuitId,
    operation: room.operation,
    raceLength: room.raceLength,
    powerUpsEnabled: room.powerUpsEnabled,
  };
}

function applySetup(room: GameRoom, setup: MultiplayerSetup) {
  if (!setup || typeof setup.circuitId !== "string" || !setup.circuitId ||
      !["Addition", "Subtraction", "Multiplication", "Division", "Variables"].includes(setup.operation) ||
      !["adaptive", "locked"].includes(setup.difficultyMode) || !isDifficulty(setup.lockedDifficulty) ||
      typeof setup.powerUpsEnabled !== "boolean" || !Number.isInteger(setup.raceLength) ||
      setup.raceLength < 1 || setup.raceLength > 100) return false;
  room.circuitId = setup.circuitId;
  room.operation = setup.operation;
  room.difficultyMode = setup.difficultyMode;
  room.lockedDifficulty = setup.lockedDifficulty;
  room.powerUpsEnabled = setup.powerUpsEnabled;
  room.raceLength = setup.raceLength;
  room.guestReady = false;
  return true;
}

function handleSetup(ws: WebSocket, roomCode: string, setup: MultiplayerSetup) {
  const room = rooms.get(roomCode);
  if (!room || room.hostWs !== ws || room.status !== "waiting") return;
  if (!applySetup(room, setup)) {
    ws.send(JSON.stringify({ type: "error", message: "Could not save the race setup." }));
    return;
  }
  broadcastToRoom(roomCode, { type: "setup_updated", ...roomSettings(room) });
}

// Each driver leaves their own results independently. Only the first one reopens
// the room, so a guest who returns first keeps Ready when the host follows.
function handleRaceAgain(ws: WebSocket, roomCode: string) {
  const room = rooms.get(roomCode);
  if (!room || (room.hostWs !== ws && room.guestWs !== ws)) return;
  if (!room.hostWs || !room.guestWs) {
    ws.send(JSON.stringify({ type: "error", message: "Your opponent left the room." }));
    return;
  }
  if (room.status === "finished") {
    room.status = "waiting";
    room.guestReady = false;
  }
  if (room.status === "waiting") {
    ws.send(JSON.stringify({ type: "rematch_ready", ...roomSettings(room) }));
  }
}

function handleJoinRoom(ws: WebSocket, message: { roomCode: string; playerId: string; isHost: boolean; playerName?: string; setup?: MultiplayerSetup }) {
  const { roomCode, playerId, isHost, playerName } = message;

  if (!rooms.has(roomCode)) {
    rooms.set(roomCode, {
      hostWs: null,
      guestWs: null,
      hostId: "",
      guestId: null,
      hostName: "",
      guestName: null,
      ...emptyRoomFields(),
    });
  }

  const room = rooms.get(roomCode)!;

  if (isHost) {
    room.hostWs = ws;
    room.hostId = playerId;
    if (playerName) room.hostName = playerName;
    if (message.setup && room.status === "waiting") applySetup(room, message.setup);
  } else {
    room.guestWs = ws;
    room.guestId = playerId;
    if (playerName) room.guestName = playerName;
    room.guestReady = false;
  }

  clientToRoom.set(ws, { roomCode, playerId });

  ws.send(JSON.stringify({
    type: "joined",
    roomCode,
    isHost,
    ...roomSettings(room),
  }));

  if (room.hostWs && room.guestWs) {
    broadcastToRoom(roomCode, {
      type: "room_ready",
      guestName: room.guestName,
      hostName: room.hostName,
      ...roomSettings(room),
    });
  }
}

function handleStartCountdown(ws: WebSocket, message: {
  roomCode: string;
  circuitId?: string;
  driverId?: string;
  weather?: string;
  operation?: string;
  powerUpsEnabled?: boolean;
  questions?: any[];
  raceLength?: number;
  aeroZones?: number[];
  difficultyMode?: string;
  lockedDifficulty?: string;
}) {
  const room = rooms.get(message.roomCode);
  if (!room) return;

  const clientInfo = clientToRoom.get(ws);
  if (!clientInfo || clientInfo.playerId !== room.hostId || room.hostWs !== ws || room.status !== "waiting") return;
  if (!room.guestWs || !room.guestReady) {
    ws.send(JSON.stringify({ type: "error", message: "Wait for your rival to tap Ready." }));
    return;
  }

  const {
    roomCode,
    circuitId,
    driverId,
    weather,
    operation,
    powerUpsEnabled,
    raceLength,
    aeroZones: clientAeroZones,
  } = message;

  // Host may also send latest mode/level on start
  if (message.difficultyMode === "adaptive" || message.difficultyMode === "locked") {
    room.difficultyMode = message.difficultyMode;
  }
  if (isDifficulty(message.lockedDifficulty)) {
    room.lockedDifficulty = message.lockedDifficulty;
  }

  room.status = "countdown";
  if (raceLength !== undefined) {
    room.raceLength = raceLength;
  }
  room.hostProgress = 0;
  room.guestProgress = 0;
  room.hostMistakes = 0;
  room.guestMistakes = 0;
  room.hostFinished = false;
  room.guestFinished = false;
  room.hostFinishTime = null;
  room.guestFinishTime = null;

  // Reset power-ups state
  if (powerUpsEnabled !== undefined) {
    room.powerUpsEnabled = powerUpsEnabled;
  }
  room.hostOvertakeEnergy = 0;
  room.guestOvertakeEnergy = 0;
  room.hostAeroUsedZones = new Set();
  room.guestAeroUsedZones = new Set();
  room.hostOvertakeActive = false;
  room.guestOvertakeActive = false;
  room.hostOvertakeStartTime = null;
  room.guestOvertakeStartTime = null;
  room.hostOvertakeDuration = 0;
  room.guestOvertakeDuration = 0;
  room.hostSectorColors = [];
  room.guestSectorColors = [];
  room.sectorBestTimes = [];

  // Persist race config and (re)initialize server-authoritative difficulty
  room.circuitId = circuitId ?? room.circuitId;
  room.operation = operation ?? room.operation;
  room.isWet = weather === "wet";
  const startDifficulty =
    room.difficultyMode === "locked" ? room.lockedDifficulty : "beginner";
  room.dynamicDifficulty = initDynamicDifficulty(startDifficulty);
  room.questionsBySlot = [];
  room.hostQuestionIndex = 0;
  room.guestQuestionIndex = 0;
  const slot0 = mintSlotIfNeeded(room, 0);

  // Use client-sent AERO zones (respects sim mode), fallback to default 2 zones
  if (room.powerUpsEnabled) {
    if (clientAeroZones && Array.isArray(clientAeroZones) && clientAeroZones.length > 0) {
      room.aeroZones = clientAeroZones.map(z => Math.floor(Number(z))).filter(z => z >= 0 && z < room.raceLength);
    } else {
      room.aeroZones = [
        Math.floor(room.raceLength * 0.25),
        Math.floor(room.raceLength * 0.65)
      ];
    }
  } else {
    room.aeroZones = [];
  }

  broadcastToRoom(roomCode, {
    type: "countdown_start",
    raceLength: room.raceLength,
    circuitId,
    driverId,
    weather,
    operation,
    powerUpsEnabled: room.powerUpsEnabled,
    aeroZones: room.aeroZones,
    difficulty: room.dynamicDifficulty?.currentDifficulty ?? "beginner",
    difficultyMode: room.difficultyMode,
    lockedDifficulty: room.lockedDifficulty,
    questions: slot0
      ? [{ index: 0, display: slot0.display, answer: slot0.answer }]
      : [],
  });

  let count = 5;
  const countdownInterval = setInterval(() => {
    if (room.status !== "countdown") return clearInterval(countdownInterval);
    if (count > 0) {
      broadcastToRoom(roomCode, { type: "countdown", count });
      count--;
    } else {
      clearInterval(countdownInterval);
      room.status = "racing";
      room.raceStartTime = Date.now();
      broadcastToRoom(roomCode, { type: "race_start" });
      broadcastDifficulty(roomCode, room);
      if (slot0) broadcastQuestionsPatch(roomCode, [slot0]);
    }
  }, 1000);
}

function handleProgressUpdate(ws: WebSocket, message: { roomCode: string; progress: number; mistakes: number; aeroBonus?: boolean; overtakeBonus?: boolean; sectorColor?: string; responseTime?: number; correct?: boolean }) {
  const room = rooms.get(message.roomCode);
  if (!room || room.status !== "racing") return;

  const clientInfo = clientToRoom.get(ws);
  if (!clientInfo) return;

  const isHost = clientInfo.playerId === room.hostId;

  // Calculate expected progress increment (1 normally, 2 with AERO or OVERTAKE bonus)
  const hasDoubleBonus = message.aeroBonus || message.overtakeBonus;
  const expectedIncrement = hasDoubleBonus ? 2 : 1;

  // Track previous progress for sector best time calculation
  const previousProgress = isHost ? room.hostProgress : room.guestProgress;

  // Validate progress is sequential (can only increment by 1 or 2 with bonus)
  if (isHost) {
    const expectedProgress = room.hostProgress + expectedIncrement;
    if (message.progress !== expectedProgress) return; // Reject out-of-order updates
    room.hostProgress = message.progress;
    room.hostMistakes = message.mistakes;
    // Store sector color(s) - push twice for bonus (2-sector jump)
    if (message.sectorColor) {
      room.hostSectorColors.push(message.sectorColor);
      if (hasDoubleBonus) {
        room.hostSectorColors.push(message.sectorColor);
      }
    }
  } else {
    const expectedProgress = room.guestProgress + expectedIncrement;
    if (message.progress !== expectedProgress) return; // Reject out-of-order updates
    room.guestProgress = message.progress;
    room.guestMistakes = message.mistakes;
    // Store sector color(s) - push twice for bonus (2-sector jump)
    if (message.sectorColor) {
      room.guestSectorColors.push(message.sectorColor);
      if (hasDoubleBonus) {
        room.guestSectorColors.push(message.sectorColor);
      }
    }
  }

  // Update per-sector best times (only for correct answers with responseTime)
  if (message.responseTime !== undefined && message.sectorColor !== 'red') {
    const newProgress = message.progress;
    for (let s = previousProgress; s < newProgress; s++) {
      const currentBest = room.sectorBestTimes[s];
      if (!currentBest || message.responseTime < currentBest.bestTime) {
        room.sectorBestTimes[s] = { bestTime: message.responseTime, holder: isHost ? 'host' : 'guest' };
      }
    }
  }

  broadcastToRoom(message.roomCode, {
    type: "opponent_progress",
    hostProgress: room.hostProgress,
    guestProgress: room.guestProgress,
    hostMistakes: room.hostMistakes,
    guestMistakes: room.guestMistakes,
    hostSectorColors: room.hostSectorColors,
    guestSectorColors: room.guestSectorColors,
    sectorBestTimes: room.sectorBestTimes
  });

  // Server-authoritative dynamic difficulty: update FIRST, then advance this
  // player's question slot, then mint the next slot if it doesn't exist yet.
  // Locked mode: skip promotion/demotion; still mint at fixed difficulty.
  const operationType = room.operation || 'Addition';
  if (
    room.difficultyMode === 'adaptive' &&
    room.dynamicDifficulty &&
    typeof message.responseTime === 'number'
  ) {
    const wasCorrect = message.correct !== false; // default true for older clients mid-deploy
    room.dynamicDifficulty = updateDynamicDifficulty(
      room.dynamicDifficulty,
      wasCorrect,
      message.responseTime,
      operationType,
      false, // slowerThanBot — MP v1
      'hard', // Adaptive soft-caps at F1; Pro is Locked-only
    );
    broadcastDifficulty(message.roomCode, room);
  }

  const isHostPlayer = clientInfo.playerId === room.hostId;
  if (isHostPlayer) {
    room.hostQuestionIndex += 1;
  } else {
    room.guestQuestionIndex += 1;
  }
  const nextSlot = isHostPlayer ? room.hostQuestionIndex : room.guestQuestionIndex;
  const minted = mintSlotIfNeeded(room, nextSlot);
  if (minted) {
    broadcastQuestionsPatch(message.roomCode, [minted]);
  }
}

function handleMistakeUpdate(ws: WebSocket, message: { roomCode: string; mistakes: number; responseTime?: number }) {
  const room = rooms.get(message.roomCode);
  if (!room || room.status !== "racing") return;

  const clientInfo = clientToRoom.get(ws);
  if (!clientInfo) return;

  // Update mistakes only (no progress change) - used for realism mode retries
  if (clientInfo.playerId === room.hostId) {
    room.hostMistakes = message.mistakes;
  } else {
    room.guestMistakes = message.mistakes;
  }

  broadcastToRoom(message.roomCode, {
    type: "opponent_progress",
    hostProgress: room.hostProgress,
    guestProgress: room.guestProgress,
    hostMistakes: room.hostMistakes,
    guestMistakes: room.guestMistakes,
    hostSectorColors: room.hostSectorColors,
    guestSectorColors: room.guestSectorColors
  });

  // Mistake-only retry: still feeds the shared difficulty model as a wrong
  // answer when Adaptive; Locked mode never promotes/demotes.
  if (
    room.difficultyMode === 'adaptive' &&
    room.dynamicDifficulty &&
    typeof message.responseTime === 'number'
  ) {
    room.dynamicDifficulty = updateDynamicDifficulty(
      room.dynamicDifficulty,
      false,
      message.responseTime,
      room.operation || 'Addition',
      false,
      'hard',
    );
    broadcastDifficulty(message.roomCode, room);
  }
}

function finishIfReady(code: string, room: GameRoom) {
  if (room.hostFinishTime === null || room.guestFinishTime === null) return false;
  room.status = "finished";
  const winner = multiplayerWinner(
    { time: room.hostFinishTime, mistakes: room.hostMistakes },
    { time: room.guestFinishTime, mistakes: room.guestMistakes },
  );
  broadcastToRoom(code, {
    type: "race_complete",
    winnerId: winner === "host" ? room.hostId : winner === "guest" ? room.guestId : null,
    hostFinishTime: room.hostFinishTime,
    guestFinishTime: room.guestFinishTime,
    hostMistakes: room.hostMistakes,
    guestMistakes: room.guestMistakes,
  });
  return true;
}

function handleRaceFinished(ws: WebSocket, message: { roomCode: string; finishTime: number; mistakes: number; finalProgress: number; crashed?: boolean }) {
  const room = rooms.get(message.roomCode);
  if (!room || room.status !== "racing") return;

  const clientInfo = clientToRoom.get(ws);
  if (!clientInfo) return;

  // For crashes (realism mode 11 mistakes), skip progress validation
  const isCrash = message.crashed === true;
  
  if (!isCrash) {
    // Validate that player has completed all laps via progress_update messages
    // Stored progress must already equal raceLength (all progress updates received)
    if (message.finalProgress !== room.raceLength) {
      log(`Rejected race_finished: finalProgress ${message.finalProgress} != raceLength ${room.raceLength}`, "ws");
      return;
    }
  }
  
  if (clientInfo.playerId === room.hostId) {
    if (room.hostFinished) return; // Already finished - prevent duplicate claims
    // For crashes, skip stored progress validation
    if (!isCrash && room.hostProgress !== room.raceLength) {
      log(`Rejected host race_finished: stored progress ${room.hostProgress} != raceLength ${room.raceLength}`, "ws");
      return;
    }
    room.hostFinished = true;
    room.hostFinishTime = message.finishTime;
    room.hostMistakes = message.mistakes;
  } else {
    if (room.guestFinished) return; // Already finished - prevent duplicate claims
    // For crashes, skip stored progress validation
    if (!isCrash && room.guestProgress !== room.raceLength) {
      log(`Rejected guest race_finished: stored progress ${room.guestProgress} != raceLength ${room.raceLength}`, "ws");
      return;
    }
    room.guestFinished = true;
    room.guestFinishTime = message.finishTime;
    room.guestMistakes = message.mistakes;
  }

  if (!finishIfReady(message.roomCode, room)) {
    broadcastToRoom(message.roomCode, {
      type: "player_finished",
      playerId: clientInfo.playerId,
      finishTime: message.finishTime,
      mistakes: message.mistakes
    });
  }
}

// Power-ups handlers
function handleTogglePowerUps(ws: WebSocket, message: { roomCode: string; enabled: boolean }) {
  const room = rooms.get(message.roomCode);
  if (!room || room.status !== "waiting") return;

  const clientInfo = clientToRoom.get(ws);
  if (!clientInfo) return;

  // Only host can toggle power-ups
  if (clientInfo.playerId !== room.hostId) return;

  room.powerUpsEnabled = message.enabled;
  room.guestReady = false;
  broadcastToRoom(message.roomCode, {
    type: "power_ups_toggled",
    enabled: message.enabled,
    guestReady: false,
  });
}

function handleSetDifficultySettings(ws: WebSocket, message: {
  roomCode: string;
  difficultyMode?: string;
  lockedDifficulty?: string;
}) {
  const room = rooms.get(message.roomCode);
  if (!room || room.status !== "waiting") return;

  const clientInfo = clientToRoom.get(ws);
  if (!clientInfo || clientInfo.playerId !== room.hostId) return;

  if (message.difficultyMode === "adaptive" || message.difficultyMode === "locked") {
    room.difficultyMode = message.difficultyMode;
  }
  if (isDifficulty(message.lockedDifficulty)) {
    room.lockedDifficulty = message.lockedDifficulty;
  }
  room.guestReady = false;
  broadcastDifficultySettings(message.roomCode, room);
}

function handleSetGuestReady(ws: WebSocket, message: { roomCode: string; ready: boolean }) {
  const room = rooms.get(message.roomCode);
  if (!room || room.status !== "waiting") return;

  const clientInfo = clientToRoom.get(ws);
  if (!clientInfo || clientInfo.playerId !== room.guestId) return;

  room.guestReady = !!message.ready;
  broadcastDifficultySettings(message.roomCode, room);
}

function handleEnergyUpdate(ws: WebSocket, message: { roomCode: string; energy: number }) {
  const room = rooms.get(message.roomCode);
  if (!room || room.status !== "racing" || !room.powerUpsEnabled) return;

  const clientInfo = clientToRoom.get(ws);
  if (!clientInfo) return;

  const isHost = clientInfo.playerId === room.hostId;
  const newEnergy = Math.max(0, Math.min(100, message.energy));

  if (isHost) {
    room.hostOvertakeEnergy = newEnergy;
  } else {
    room.guestOvertakeEnergy = newEnergy;
  }

  // Broadcast energy update to opponent
  broadcastToRoom(message.roomCode, {
    type: "energy_sync",
    hostEnergy: room.hostOvertakeEnergy,
    guestEnergy: room.guestOvertakeEnergy
  });
}

function handleActivateOvertake(ws: WebSocket, message: { roomCode: string }) {
  const room = rooms.get(message.roomCode);
  if (!room || room.status !== "racing" || !room.powerUpsEnabled) return;

  const clientInfo = clientToRoom.get(ws);
  if (!clientInfo) return;

  const isHost = clientInfo.playerId === room.hostId;
  const playerEnergy = isHost ? room.hostOvertakeEnergy : room.guestOvertakeEnergy;
  const playerProgress = isHost ? room.hostProgress : room.guestProgress;
  const opponentProgress = isHost ? room.guestProgress : room.hostProgress;

  // Validate activation conditions
  if (playerEnergy <= 0) return;

  // Must be behind (fewer or equal sectors) AND within 2 sectors
  const behindOrEqual = playerProgress <= opponentProgress;
  const withinRange = Math.abs(opponentProgress - playerProgress) <= 2;
  if (!behindOrEqual || !withinRange) return;

  // Calculate boost duration: (energy / 100) * 5000ms
  const boostDuration = Math.round((playerEnergy / 100) * 5000);

  // Mark overtake as active and record start time
  // Energy will drain over time on client - server stores initial energy for validation
  if (isHost) {
    room.hostOvertakeActive = true;
    room.hostOvertakeStartTime = Date.now();
    room.hostOvertakeDuration = boostDuration;
  } else {
    room.guestOvertakeActive = true;
    room.guestOvertakeStartTime = Date.now();
    room.guestOvertakeDuration = boostDuration;
  }

  // Notify the activator they successfully activated
  ws.send(JSON.stringify({
    type: "overtake_activated",
    duration: boostDuration,
    energy: playerEnergy
  }));

  // Notify opponent that player activated overtake (no freeze, just info)
  const opponentWs = isHost ? room.guestWs : room.hostWs;
  if (opponentWs?.readyState === WebSocket.OPEN) {
    opponentWs.send(JSON.stringify({
      type: "opponent_overtake_activated",
      player: isHost ? "host" : "guest"
    }));
  }
}

function handleDeactivateOvertake(ws: WebSocket, message: { roomCode: string; reason: "manual" | "wrong_answer" | "timeout"; remainingEnergy?: number }) {
  const room = rooms.get(message.roomCode);
  if (!room || room.status !== "racing" || !room.powerUpsEnabled) return;

  const clientInfo = clientToRoom.get(ws);
  if (!clientInfo) return;

  const isHost = clientInfo.playerId === room.hostId;

  // Check if this player has an active overtake
  const hasActiveOvertake = isHost ? room.hostOvertakeActive : room.guestOvertakeActive;
  if (!hasActiveOvertake) return;

  const reason = message.reason || "manual";

  // Deactivate overtake
  if (isHost) {
    room.hostOvertakeActive = false;
    room.hostOvertakeStartTime = null;
    room.hostOvertakeDuration = 0;
    // On wrong answer: deplete all energy. On manual: preserve remaining energy. On timeout: energy is 0.
    if (reason === "wrong_answer") {
      room.hostOvertakeEnergy = 0;
    } else if (reason === "manual" && message.remainingEnergy !== undefined) {
      room.hostOvertakeEnergy = message.remainingEnergy;
    } else {
      room.hostOvertakeEnergy = 0;
    }
  } else {
    room.guestOvertakeActive = false;
    room.guestOvertakeStartTime = null;
    room.guestOvertakeDuration = 0;
    if (reason === "wrong_answer") {
      room.guestOvertakeEnergy = 0;
    } else if (reason === "manual" && message.remainingEnergy !== undefined) {
      room.guestOvertakeEnergy = message.remainingEnergy;
    } else {
      room.guestOvertakeEnergy = 0;
    }
  }

  // Notify both players
  broadcastToRoom(message.roomCode, {
    type: "overtake_ended",
    player: isHost ? "host" : "guest",
    reason,
    remainingEnergy: isHost ? room.hostOvertakeEnergy : room.guestOvertakeEnergy
  });
}

function handleActivateAero(ws: WebSocket, message: { roomCode: string; zone: number }) {
  const room = rooms.get(message.roomCode);
  if (!room || room.status !== "racing" || !room.powerUpsEnabled) return;

  const clientInfo = clientToRoom.get(ws);
  if (!clientInfo) return;

  const isHost = clientInfo.playerId === room.hostId;

  // Validate zone exists
  if (!room.aeroZones.includes(message.zone)) return;

  // Check if zone already used by this player
  const usedZones = isHost ? room.hostAeroUsedZones : room.guestAeroUsedZones;
  if (usedZones.has(message.zone)) return;

  // Mark zone as used
  usedZones.add(message.zone);

  // Confirm activation to player
  ws.send(JSON.stringify({
    type: "aero_activated",
    zone: message.zone
  }));
}

function broadcastToRoom(roomCode: string, message: any) {
  const room = rooms.get(roomCode);
  if (!room) return;

  const data = JSON.stringify(message);
  if (room.hostWs?.readyState === WebSocket.OPEN) {
    room.hostWs.send(data);
  }
  if (room.guestWs?.readyState === WebSocket.OPEN) {
    room.guestWs.send(data);
  }
}

function mintSlotIfNeeded(room: GameRoom, slot: number): { index: number; display: string; answer: number } | null {
  if (slot < 0) return null;
  if (room.questionsBySlot[slot]) {
    const q = room.questionsBySlot[slot]!;
    return { index: slot, display: q.display, answer: q.answer };
  }
  if (!room.circuitId || !room.dynamicDifficulty) return null;
  const generated = generateQuestion(
    room.circuitId,
    room.dynamicDifficulty.currentDifficulty,
    room.isWet,
    0,
    room.questionsBySlot[slot - 1]?.display,
    room.operation || undefined
  );
  room.questionsBySlot[slot] = { display: generated.display, answer: generated.answer };
  return { index: slot, display: generated.display, answer: generated.answer };
}

function broadcastDifficulty(roomCode: string, room: GameRoom) {
  if (!room.dynamicDifficulty) return;
  broadcastToRoom(roomCode, {
    type: "difficulty_sync",
    difficulty: room.dynamicDifficulty.currentDifficulty as Difficulty,
  });
}

function broadcastQuestionsPatch(
  roomCode: string,
  patches: Array<{ index: number; display: string; answer: number }>
) {
  if (patches.length === 0) return;
  broadcastToRoom(roomCode, { type: "questions_patch", questions: patches });
}

export function createRoom(roomCode: string, hostId: string, raceLength: number = 20): void {
  rooms.set(roomCode, {
    hostWs: null,
    guestWs: null,
    hostId,
    guestId: null,
    hostName: "",
    guestName: null,
    ...emptyRoomFields({ raceLength, powerUpsEnabled: false }),
  });
}

export function getRoomStatus(roomCode: string): GameRoom | undefined {
  return rooms.get(roomCode);
}
