import { connection } from "next/server";
import { Suspense } from "react";
import { Hello } from "./hello";

async function NestHello() {
  await connection();
  return <Hello nestUrl={process.env.NEST_URL ?? "http://localhost:4000"} />;
}

export default function Page() {
  return (
    <Suspense>
      <NestHello />
    </Suspense>
  );
}
