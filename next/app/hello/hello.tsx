"use client";

import { useEffect, useState } from "react";
import { io } from "socket.io-client";

export function Hello({ nestUrl }: { nestUrl: string }) {
  const [message, setMessage] = useState("connecting…");

  useEffect(() => {
    // websocket only: nest sends no CORS headers, which HTTP long-polling needs
    const socket = io(nestUrl, { transports: ["websocket"] });
    socket.emit("hello", "Next.js", setMessage);
    return () => void socket.disconnect();
  }, [nestUrl]);

  return <p>{message}</p>;
}
