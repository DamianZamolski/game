import { PrismaClient } from "./generated/prisma/client.js";
import { helloSchema, type Hello } from "@game/shared";
import {
  Injectable,
  Module,
  type OnModuleDestroy,
  StandardSchemaValidationPipe,
  UsePipes,
} from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import { type NestNodeApplication, NodeAdapter } from "@nestjs/platform-node";
import { MessageBody, SubscribeMessage, WebSocketGateway, WsException } from "@nestjs/websockets";
import { PrismaPg } from "@prisma/adapter-pg";

@Injectable()
class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(config: ConfigService) {
    super({
      adapter: new PrismaPg({ connectionString: config.getOrThrow<string>("DATABASE_URL") }),
    });
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}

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
  imports: [ConfigModule.forRoot({ isGlobal: true })],
  providers: [AppGateway, PrismaService],
})
class AppModule {}

async function bootstrap() {
  const app = await NestFactory.create<NestNodeApplication>(AppModule, new NodeAdapter());
  app.enableShutdownHooks();
  await app.listen(process.env["PORT"] ?? 3000);
}
await bootstrap();
