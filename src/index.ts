
import { createServer } from "node:http";
import { Server } from "socket.io";

import { createApp } from "./app.ts";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from "./shared/types.ts";

const app = createApp();

const httpServer = createServer(app);

const io = new Server<
  ClientToServerEvents,
  ServerToClientEvents
>(httpServer);

const PORT = Number(process.env.PORT) || 3000;

io.on("connection", (socket) => {
  console.log("A user connected:", socket.id);

  io.emit("study:presence", {
    count: io.engine.clientsCount,
  });

  socket.on("study:finish", (data) => {

    console.log("Study finished:", data);
    socket.broadcast.emit("study:activity", {
      text: `Finished ${data.collectionTitle} with ${data.accuracy}% accuracy`,
    });
  });



  socket.on("disconnect", () => {
    console.log("A user disconnected:", socket.id);

    io.emit("study:presence", {
      count: io.engine.clientsCount,
    });
  });
});

httpServer.listen(PORT, () => {
  console.log(`Flashcards server running at http://localhost:${PORT}`);
});
