import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { MAX_PLAYERS_PER_ROOM, parseClientMessage, ROOM_TICK_RATE, type PlayerState, type ServerMessage } from "@shafted/shared";
import { WebSocket, WebSocketServer } from "ws";

const port = Number(process.env.PORT ?? 2567);
const players = new Map<WebSocket, PlayerState>();
const lastInputAt = new Map<WebSocket, number>();
const rateWindows = new Map<WebSocket, { startedAt: number; count: number }>();
const httpServer = createServer((request, response) => {
  if (request.url === "/health") {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ status: "ok", players: players.size }));
    return;
  }
  response.writeHead(404).end();
});
const sockets = new WebSocketServer({ server: httpServer, path: "/socket", maxPayload: 4096 });

function send(socket: WebSocket, message: ServerMessage): void {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}

function broadcast(message: ServerMessage, except?: WebSocket): void {
  for (const socket of players.keys()) {
    if (socket !== except) send(socket, message);
  }
}

sockets.on("connection", (socket) => {
  if (players.size >= MAX_PLAYERS_PER_ROOM) {
    send(socket, { type: "error", message: "This mine is full." });
    socket.close(1013, "Room full");
    return;
  }
  rateWindows.set(socket, { startedAt: Date.now(), count: 0 });

  socket.on("message", (data) => {
    const nowForRate = Date.now();
    const rate = rateWindows.get(socket);
    if (!rate || nowForRate - rate.startedAt >= 1000) {
      rateWindows.set(socket, { startedAt: nowForRate, count: 1 });
    } else {
      rate.count += 1;
      if (rate.count > 40) {
        send(socket, { type: "error", message: "Too many updates. Slow down." });
        if (rate.count > 80) socket.close(1008, "Input rate exceeded");
        return;
      }
    }

    let raw: unknown;
    try {
      raw = JSON.parse(data.toString());
    } catch {
      send(socket, { type: "error", message: "Invalid message encoding." });
      return;
    }

    const message = parseClientMessage(raw);
    if (!message) {
      send(socket, { type: "error", message: "Invalid client message." });
      return;
    }

    const player = players.get(socket);
    if (message.type === "join") {
      if (player) {
        player.displayName = message.displayName;
        return;
      }
      const joined: PlayerState = {
        id: randomUUID(),
        displayName: message.displayName,
        position: { x: 0, y: 0.35, z: 0 },
        yaw: 0,
        jawOpen: 0
      };
      players.set(socket, joined);
      lastInputAt.set(socket, Date.now());
      send(socket, { type: "welcome", id: joined.id, players: [...players.values()] });
      broadcast({ type: "playerJoined", player: joined }, socket);
      return;
    }

    if (!player) {
      send(socket, { type: "error", message: "Join the room before sending input." });
      return;
    }
    const now = Date.now();
    const elapsed = Math.min(0.25, Math.max(1 / 120, (now - (lastInputAt.get(socket) ?? now)) / 1000));
    lastInputAt.set(socket, now);
    const offset = {
      x: message.position.x - player.position.x,
      y: message.position.y - player.position.y,
      z: message.position.z - player.position.z
    };
    const distance = Math.hypot(offset.x, offset.y, offset.z);
    const maxTravel = 12 * elapsed;
    const scale = distance > maxTravel ? maxTravel / distance : 1;
    player.position = {
      x: player.position.x + offset.x * scale,
      y: player.position.y + offset.y * scale,
      z: player.position.z + offset.z * scale
    };
    player.yaw = Math.atan2(Math.sin(message.yaw), Math.cos(message.yaw));
    player.jawOpen = message.jawOpen;
  });

  socket.on("close", () => {
    const player = players.get(socket);
    if (player) {
      players.delete(socket);
      lastInputAt.delete(socket);
      broadcast({ type: "playerLeft", id: player.id });
    }
    rateWindows.delete(socket);
  });
});

const tick = setInterval(() => {
  if (players.size === 0) return;
  broadcast({ type: "snapshot", players: [...players.values()] });
}, 1000 / ROOM_TICK_RATE);

httpServer.listen(port, "0.0.0.0", () => {
  console.log(`SHAFTED room listening on ws://localhost:${port}/socket`);
});

function shutdown(): void {
  clearInterval(tick);
  sockets.close();
  httpServer.close();
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
