import { helloSchema, type Hello } from "@game/shared";
import { Module, StandardSchemaValidationPipe, UsePipes } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import { DrizzleModule } from "@nestjs/drizzle";
import { type NestNodeApplication, NodeAdapter } from "@nestjs/platform-node";
import { MessageBody, SubscribeMessage, WebSocketGateway, WsException } from "@nestjs/websockets";
import { drizzle } from "drizzle-orm/node-postgres";

@WebSocketGateway()
// the pipe's default BadRequestException reaches socket clients as "Internal server error"
@UsePipes(
  new StandardSchemaValidationPipe({
    exceptionFactory: (issues) => new WsException(issues.map((issue) => issue.message).join("; ")),
  }),
)
class AppGateway {
  @SubscribeMessage("hello")
  hello(@MessageBody({ schema: helloSchema }) name: Hello): string {
    return `Hello ${name || "World"}!`;
  }
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    DrizzleModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        drizzle,
        connection: config.getOrThrow<string>("DATABASE_URL"),
      }),
    }),
  ],
  providers: [AppGateway],
})
class AppModule {}

async function bootstrap() {
  const app = await NestFactory.create<NestNodeApplication>(AppModule, new NodeAdapter());
  app.enableShutdownHooks();
  await app.listen(process.env["PORT"] ?? 3000);
}
await bootstrap();
