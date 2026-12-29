import { z } from "zod";

export const helloSchema = z.string().max(100).optional();

export interface ClientToServerEvents {
  hello: (name: z.input<typeof helloSchema>, ack: (message: string) => void) => void;
}

export interface ServerToClientEvents {
  exception: (error: { status: "error"; message: string }) => void;
}
