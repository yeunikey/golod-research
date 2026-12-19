import "reflect-metadata";
import {
  Controller,
  Get,
  Module,
  Query,
  ServiceUnavailableException,
  Injectable,
  OnModuleDestroy,
  Post,
  Body,
  HttpCode,
  Header,
  BadRequestException,
  StreamableFile,
} from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { NestExpressApplication } from "@nestjs/platform-express";
import { raw } from "express";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { networkInterfaces } from "node:os";
import { resolve } from "node:path";
import QR from "qrcode";
const ip =
  Object.values(networkInterfaces())
    .flat()
    .find((a) => a?.address.startsWith("192.168."))?.address || "127.0.0.1";
const base = process.env.ATLAS_ORIGIN
  ? new URL("/", process.env.ATLAS_ORIGIN).href
  : "http://" + ip + ":4173/";

@Injectable()
class PythonSearch implements OnModuleDestroy {
  private proc = spawn(
    process.env.PYTHON ||
      (process.platform === "win32"
        ? ".venv/Scripts/python.exe"
        : ".venv/bin/python"),
    ["-X", "utf8", "ai/atlas.py"],
    { windowsHide: true },
  );
  private pending: Array<{ resolve: Function; reject: Function }> = [];
  private failed = false;
  constructor() {
    this.proc.stderr.pipe(process.stderr);
    createInterface({ input: this.proc.stdout }).on("line", (line) => {
      const task = this.pending.shift();
      try {
        task?.resolve(JSON.parse(line));
      } catch {
        task?.reject(new ServiceUnavailableException());
      }
    });
    const stop = () => {
      this.failed = true;
      this.pending
        .splice(0)
        .forEach((t) => t.reject(new ServiceUnavailableException()));
    };
    this.proc.on("error", stop).on("exit", stop);
  }
  search(
    q: string,
    point?: number,
    role = 0,
    previous = "",
    documentId?: number,
    photoId?: number,
    narrate?: number,
  ) {
    if (this.failed || this.pending.length >= 8)
      throw new ServiceUnavailableException();
    return new Promise((resolve, reject) => {
      this.pending.push({ resolve, reject });
      this.proc.stdin.write(
        JSON.stringify({
          q: q.slice(0, 300),
          point,
          role,
          documentId,
          photoId,
          narrate,
          previous: previous.slice(0, 300),
        }) + "\n",
      );
    });
  }
  onModuleDestroy() {
    this.proc.kill();
  }
}
@Controller()
class AtlasController {
  constructor(private readonly ai: PythonSearch) {}
  @Get("ask") ask(@Query("q") q: string) {
    return typeof q === "string" && q.trim() ? this.ai.search(q) : [];
  }
  private converting = false;
  @Post("scene")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async scene(@Body() photo: Buffer) {
    if (
      !Buffer.isBuffer(photo) ||
      photo[0] !== 255 ||
      photo[1] !== 216 ||
      photo.length > 3 * 1024 * 1024
    )
      throw new BadRequestException();
    if (this.converting) throw new ServiceUnavailableException();
    this.converting = true;
    try {
      const bytes = await new Promise<Buffer>((resolve, reject) => {
        const child = spawn(
          process.env.PYTHON ||
            (process.platform === "win32"
              ? ".venv/Scripts/python.exe"
              : ".venv/bin/python"),
          ["ai/scenes.py", "--stdin"],
          { windowsHide: true, timeout: 60000 },
        );
        const chunks: Buffer[] = [];
        child.stdout.on("data", (data) => chunks.push(data));
        child.stderr.resume();
        child.on("error", () => reject(new ServiceUnavailableException()));
        child.stdin.on("error", () => reject(new BadRequestException()));
        child.once("close", (code) =>
          code === 0
            ? resolve(Buffer.concat(chunks))
            : reject(new BadRequestException()),
        );
        child.stdin.end(photo);
      });
      return new StreamableFile(bytes);
    } finally {
      this.converting = false;
    }
  }
  @Get("link") link() {
    return base;
  }
  @Post("ask")
  @HttpCode(200)
  answer(
    @Body()
    body: {
      q?: string;
      point?: number;
      role?: number;
      previous?: string;
      documentId?: number;
      photoId?: number;
      narrate?: number;
    },
  ) {
    if (body?.narrate !== undefined) {
      const year = body.narrate;
      if (!Number.isInteger(year) || year < 1925 || year > 1933)
        throw new BadRequestException("Недопустимый год показа");
      return this.ai.search(
        "Рассказ гида",
        undefined,
        0,
        "",
        undefined,
        undefined,
        year,
      );
    }
    if (typeof body?.q !== "string" || !body.q.trim())
      return { answer: "Введите вопрос", sources: [] };
    return this.ai.search(
      body.q,
      Number.isInteger(body.point) ? body.point : undefined,
      Number.isInteger(body.role) ? body.role : 0,
      typeof body.previous === "string" ? body.previous : "",
      Number.isInteger(body.documentId) ? body.documentId : undefined,
      Number.isInteger(body.photoId) ? body.photoId : undefined,
    );
  }
}
@Module({ providers: [PythonSearch], controllers: [AtlasController] })
class AppModule {}
async function start() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.use("/scene", raw({ type: "application/octet-stream", limit: "3mb" }));
  app.useStaticAssets(resolve("out"));
  app.enableShutdownHooks();
  await QR.toFile("QR.png", base, { width: 800 });
  await QR.toFile("QR-watch.png", base + "#watch", { width: 800 });
  await app.listen(4173, "0.0.0.0");
  console.log(base);
}
start();
