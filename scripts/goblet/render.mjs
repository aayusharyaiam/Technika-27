/**
 * Renders the Goblet of Trials for /events from the 3D model in goblet.frag.
 * Needs Google Chrome and a GPU:  node scripts/goblet/render.mjs
 *
 * Output (public/goblet), all in the 280 x 540 frame used by GobletChalice:
 *   goblet-inside.webp  far wall of the cup, drawn behind the flame
 *   goblet.webp         everything in front of the flame
 *   goblet-light.webp   where firelight falls (alpha mask, tinted live in CSS)
 */
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const frag = readFileSync(new URL("./goblet.frag", import.meta.url), "utf8");
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist"],
});
const page = await browser.newPage();

for (const [pass, name] of [[0, "goblet"], [1, "goblet-inside"], [2, "goblet-light"]]) {
  const url = await page.evaluate(async ({ frag, pass }) => {
    const scale = 2.4, samples = 3, tile = 96; // small tiles keep the GPU watchdog happy
    const W = Math.round(280 * scale), H = Math.round(540 * scale);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = tile * samples;
    const gl = canvas.getContext("webgl2", { premultipliedAlpha: false, preserveDrawingBuffer: true });
    const program = gl.createProgram();
    const vert = "#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}";
    for (const [type, source] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    gl.useProgram(program);
    gl.uniform1f(gl.getUniformLocation(program, "uScale"), scale * samples);
    gl.uniform1i(gl.getUniformLocation(program, "uPass"), pass);
    gl.viewport(0, 0, canvas.width, canvas.height);
    const out = new OffscreenCanvas(W, H);
    const ctx = out.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    for (let y = 0; y < H; y += tile) {
      for (let x = 0; x < W; x += tile) {
        gl.uniform2f(gl.getUniformLocation(program, "uOff"), x * samples, (H - y - tile) * samples);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.finish();
        ctx.drawImage(canvas, x, y, tile, tile);
      }
    }
    const blob = await out.convertToBlob({ type: "image/webp", quality: 0.84 });
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.readAsDataURL(blob);
    });
  }, { frag, pass });
  writeFileSync(new URL(`../../public/goblet/${name}.webp`, import.meta.url), Buffer.from(url.split(",")[1], "base64"));
}
await browser.close();
