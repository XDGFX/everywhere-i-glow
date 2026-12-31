import type { Shader } from "./shaders";

export type Tex = { t: WebGLTexture; w: number; h: number };
type Uniform = {
  tex(name: string, t: Tex): void;
  volume(name: string, t: WebGLTexture): void;
  f(name: string, ...v: number[]): void;
  i(name: string, v: number): void;
  four(name: string, v: Float32Array): void;
  turn(name: string, axes: number[][]): void;
};

/** Looking at four spots in every pixel smooths edges. Each look adds a quarter to the picture. */
export const LOOKS = [[-0.375, -0.125], [0.125, -0.375], [0.375, 0.125], [-0.125, 0.375]] as const;

/** A canvas's size on screen, in the screen's own pixels. `clientWidth` is rounded, which can be a pixel out. */
export function pixels(canvas: HTMLCanvasElement) {
  const scale = window.devicePixelRatio || 1;
  // A hidden one has no size, and its style would only say "100%".
  if (!canvas.clientWidth) return { w: 0, h: 0, scale };
  const { width, height } = getComputedStyle(canvas);
  return { w: Math.round(parseFloat(width) * scale), h: Math.round(parseFloat(height) * scale), scale };
}

/**
 * A canvas's WebGL. If the system takes it away, as phones do when short of memory, everything drawn from is lost with
 * it. The page starts again once it is back, as trips are always saved by then.
 */
export function webgl(canvas: HTMLCanvasElement, options: WebGLContextAttributes) {
  canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
  canvas.addEventListener("webglcontextrestored", () => location.reload());
  const gl = canvas.getContext("webgl2", { antialias: false, depth: false, ...options });
  return gl && (gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float")) ? gl : null;
}

/** The parts of WebGL the globe uses: programs made when first needed, textures, and drawing over a whole texture. */
export class Painter {
  private made = new Map<string, { p: WebGLProgram; set: Uniform; start(): void }>();
  private started = new Map<string, WebGLProgram>();
  private quad: WebGLBuffer;
  private target: WebGLFramebuffer;

  constructor(readonly gl: WebGL2RenderingContext) {
    this.target = gl.createFramebuffer()!;
    this.quad = this.buffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
  }

  buffer(data?: Float32Array) {
    const gl = this.gl, b = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    if (data) gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return b;
  }

  /** Starts making a program. Asking how it went is what waits for it, so that is left until it is used. */
  prepare({ name, vs, fs }: Shader) {
    const gl = this.gl, p = gl.createProgram()!;
    for (const [kind, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const s = gl.createShader(kind)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(p, s);
    }
    gl.bindAttribLocation(p, 0, "corner");
    gl.linkProgram(p);
    this.started.set(name, p);
    return p;
  }

  use(shader: Shader): Uniform {
    let made = this.made.get(shader.name);
    if (!made) {
      const gl = this.gl, p = this.started.get(shader.name) ?? this.prepare(shader);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS))
        throw new Error(`${shader.name}: ${gl.getProgramInfoLog(p)} ${gl.getAttachedShaders(p)!.map((s) => gl.getShaderInfoLog(s)).join(" ")}`);
      this.made.set(shader.name, (made = this.uniforms(p)));
    }
    this.gl.useProgram(made.p);
    made.start();
    return made.set;
  }

  private uniforms(p: WebGLProgram) {
    const gl = this.gl, where = new Map<string, WebGLUniformLocation | null>();
    let next = 0;
    const at = (n: string) => {
      if (!where.has(n)) where.set(n, gl.getUniformLocation(p, n));
      return where.get(n)!;
    };
    const bind = (kind: number, name: string, t: WebGLTexture) => {
      gl.activeTexture(gl.TEXTURE0 + next);
      gl.bindTexture(kind, t);
      gl.uniform1i(at(name), next++);
    };
    const set: Uniform = {
      tex: (n, t) => bind(gl.TEXTURE_2D, n, t.t),
      volume: (n, t) => bind(gl.TEXTURE_3D, n, t),
      f: (n, ...v) => {
        if (v.length === 1) gl.uniform1f(at(n), v[0]);
        else if (v.length === 2) gl.uniform2fv(at(n), v);
        else if (v.length === 3) gl.uniform3fv(at(n), v);
        else gl.uniform4fv(at(n), v);
      },
      i: (n, v) => gl.uniform1i(at(n), v),
      four: (n, v) => gl.uniform4fv(at(n), v),
      turn: (n, axes) => gl.uniformMatrix3fv(at(n), false, axes.flat()),
    };
    return { p, set, start: () => { next = 0; } };
  }

  /** Draws over everything the current program covers. */
  fill() {
    const gl = this.gl;
    this.corners();
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /** Draws once for each entry in a list, `size` numbers apiece, given to the program at location 3. */
  each(list: WebGLBuffer, size: number, count: number) {
    if (!count) return;
    const gl = this.gl;
    this.corners();
    gl.bindBuffer(gl.ARRAY_BUFFER, list);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, size, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(3, 1);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    gl.vertexAttribDivisor(3, 0);
    gl.disableVertexAttribArray(3);
  }

  private corners() {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  }

  /** A blank texture. It joins up with itself east to west, unless `edged`. */
  tex(w: number, h: number, format: number, { smooth = true, edged = false } = {}): Tex {
    const gl = this.gl, t = gl.createTexture()!, near = smooth ? gl.LINEAR : gl.NEAREST;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, near);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, near);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, edged ? gl.CLAMP_TO_EDGE : gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return { t, w, h };
  }
  free(...all: Tex[]) { for (const t of all) this.gl.deleteTexture(t.t); }

  /** Says that all of what is drawn into will be drawn over. Otherwise phones first fetch what was there, which is slow. */
  over() {
    const { gl } = this;
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }
  /** Draws into a texture from here on, or onto the screen. */
  into(t: Tex) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.t, 0);
    gl.viewport(0, 0, t.w, t.h);
  }
  onto(w: number, h: number) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
  }

  /** Copies a canvas into part of a texture, the right way up. */
  paste(t: Tex, x: number, y: number, format: number, from: HTMLCanvasElement) {
    const gl = this.gl;
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, t.t);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, format, gl.UNSIGNED_BYTE, from);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  }

  /** Waits for the drawing so far. Reading a pixel back is the only sure way. */
  settle() {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return;
    const bytes = gl.getParameter(gl.IMPLEMENTATION_COLOR_READ_TYPE) === gl.UNSIGNED_BYTE;
    gl.readPixels(0, 0, 1, 1, gl.RGBA, bytes ? gl.UNSIGNED_BYTE : gl.FLOAT, bytes ? new Uint8Array(4) : new Float32Array(4));
  }
}

/** Fine noise for paper grain, the same every time. */
export function grain(gl: WebGL2RenderingContext) {
  const n = 64, t = gl.createTexture()!, px = new Uint8Array(n ** 3);
  let r = 11;
  for (let i = 0; i < px.length; i++) px[i] = (r = (r * 16807) % 2147483647) % 256;
  gl.bindTexture(gl.TEXTURE_3D, t);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, n, n, n, 0, gl.RED, gl.UNSIGNED_BYTE, px);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, k, gl.LINEAR);
  return t;
}
