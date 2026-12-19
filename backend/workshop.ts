// Separate loopback-only studio, intentionally absent from the public tunnel.
import "reflect-metadata";
import {
  Body,
  Controller,
  Header,
  Headers,
  Post,
  Module,
  HttpCode,
  ServiceUnavailableException,
  BadRequestException,
  StreamableFile,
} from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { raw } from "express";
import { spawn } from "node:child_process";
const origins = [
  "http://localhost:4173",
  "http://127.0.0.1:4173",
  "http://[::1]:4173",
];
@Controller()
class Workshop {
  private busy = false;
  @Post("sculpt")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async convert(@Body() photo: Buffer, @Headers("origin") origin: string) {
    if (
      !origins.includes(origin) ||
      !Buffer.isBuffer(photo) ||
      photo[0] !== 255 ||
      photo[1] !== 216
    )
      throw new BadRequestException();
    if (this.busy) throw new ServiceUnavailableException();
    this.busy = true;
    try {
      const data = await new Promise<Buffer>((resolve, reject) => {
        const py =
          process.env.SHAPE_PYTHON ||
          (process.platform === "win32"
            ? "models/shape-env/Scripts/python.exe"
            : "models/shape-env/bin/python");
        const child = spawn(py, ["-X", "utf8", "ai/sculpt.py", "--stdin"], {
          windowsHide: true,
          timeout: 150000,
        });
        const chunks: Buffer[] = [];
        child.stderr.pipe(process.stderr, { end: false });
        child.stdout.on("data", (data) => chunks.push(data));
        child.stdin.on("error", () => reject(new BadRequestException()));
        child.on("error", () => reject(new ServiceUnavailableException()));
        child.once("close", (code) => {
          const bytes = Buffer.concat(chunks);
          if (
            code === 0 &&
            bytes.subarray(0, 4).toString() === "glTF" &&
            bytes.length === bytes.readUInt32LE(8)
          )
            resolve(bytes);
          else reject(new BadRequestException());
        });
        child.stdin.end(photo);
      });
      return new StreamableFile(data, { type: "model/gltf-binary" });
    } finally {
      this.busy = false;
    }
  }
}
@Module({ controllers: [Workshop] })
class StudioModule {}
async function start() {
  const app = await NestFactory.create(StudioModule);
  app.enableCors({ origin: origins, methods: ["POST"] });
  app.use("/sculpt", raw({ type: "image/jpeg", limit: "3mb", inflate: false }));
  await app.listen(4175, "127.0.0.1");
}
start();
