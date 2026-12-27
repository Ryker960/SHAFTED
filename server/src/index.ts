import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { MAX_PLAYERS_PER_ROOM, parseClientMessage, ROOM_TICK_RATE, type PlayerState, type ServerMessage } from "@shafted/shared";
import { WebSocket, WebSocketServer } from "ws";

const port = Number(process.env.PORT ?? 2567);
const players = new Map<WebSocket, PlayerState>();
const httpServer = createServer((request, response) => {
  if (request.url === "/health") {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ status: "ok", players: players.size }));
    return;
  }
  response.writeHead(404).end();
});
const sockets = new WebSocketServer({ server: httpServer, path: "/socket" });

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

  socket.on("message", (data) => {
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
        position: { x: 0, y: 1.5, z: 3 },
        yaw: 0,
        jawOpen: 0
      };
      players.set(socket, joined);
      send(socket, { type: "welcome", id: joined.id, players: [...players.values()] });
      broadcast({ type: "playerJoined", player: joined }, socket);
      return;
    }

    if (!player) {
      send(socket, { type: "error", message: "Join the room before sending input." });
      return;
    }
    player.position = message.position;
    player.yaw = message.yaw;
    player.jawOpen = message.jawOpen;
  });

  socket.on("close", () => {
    const player = players.get(socket);
    if (!player) return;
    players.delete(socket);
    broadcast({ type: "playerLeft", id: player.id });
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
