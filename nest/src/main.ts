import { Controller, Get, Injectable, Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { NestNodeApplication, NodeAdapter } from "@nestjs/platform-node";
import { MessageBody, SubscribeMessage, WebSocketGateway } from "@nestjs/websockets";

@Injectable()
class AppService {
  getHello(): string {
    return "Hello World!";
  }
}

@Controller()
class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }
}

@WebSocketGateway()
class HelloGateway {
  @SubscribeMessage("hello")
  hello(@MessageBody() name?: string): string {
    return `Hello ${name || "World"}!`;
  }
}

@Module({
  controllers: [AppController],
  providers: [AppService, HelloGateway],
})
class AppModule {}

async function bootstrap() {
  const app = await NestFactory.create<NestNodeApplication>(AppModule, new NodeAdapter());
  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
