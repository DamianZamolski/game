"use client";

import { useEffect, useState } from "react";
import { io } from "socket.io-client";

export default function Hello() {
  const [message, setMessage] = useState("connecting…");

  useEffect(() => {
    // websocket only: nest sends no CORS headers, which HTTP long-polling needs
    const socket = io(process.env.NEXT_PUBLIC_NEST_URL ?? "http://localhost:4000", {
      transports: ["websocket"],
    });
    socket.emit("hello", "Next.js", setMessage);
    return () => void socket.disconnect();
  }, []);

  return <p>{message}</p>;
}
