"use client";

import { useEffect, useState } from "react";
import type { ClientToServerEvents, ServerToClientEvents } from "@game/shared";
import { io, type Socket } from "socket.io-client";

export default function Hello() {
  const [message, setMessage] = useState("connecting…");

  useEffect(() => {
    // websocket only: api sends no CORS headers, which HTTP long-polling needs
    const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io(
      process.env["NEXT_PUBLIC_API_URL"] ?? "http://localhost:4000",
      {
        transports: ["websocket"],
      },
    );
    socket.emit("hello", "Next.js", setMessage);
    return () => void socket.disconnect();
  }, []);

  return <p>{message}</p>;
}
