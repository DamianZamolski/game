import { z } from "zod";

export const helloSchema = z.number();
export type Hello = z.infer<typeof helloSchema>;
