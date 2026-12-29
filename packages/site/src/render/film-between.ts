// SPDX-License-Identifier: MIT
/**
 * WHAT LIES BETWEEN TWO FRAMES of a film, drawn from both of them. A picture
 * of the film's travels (`film.moves`) says for every point how far it goes
 * from one frame to the next, so each frame is drawn where its points are by
 * now, and a turning thing turns instead of stepping. One screen of the
 * graphics card serves every film of the page.
 *
 * The travels are seen from the picture half way between the two frames:
 * three pictures one under another, the way to the side, the way down (128
 * stands still, `reach` is the furthest, in widths of a frame), and which of
 * the two frames shows the point (black the first, white the second, grey
 * both).
 */
/** A picture's part that holds one frame. */
export interface Piece {
  name: string;
  sheet: ImageBitmap;
  x: number;
  y: number;
  width: number;
  height: number;
}
/** The three pictures of a pair's travels. */
export type Travel = [side: Piece, down: Piece, shown: Piece];

export interface Between {
  /** Draws what stands at `share` of the way from `a` to `b`; the picture lies in the lower left of `screen`. */
  draw: (a: Piece, b: Piece, travel: Travel, reach: number, share: number) => HTMLCanvasElement | null;
  close: () => void;
}

/** Frames and travels kept on the graphics card. */
const KEPT = 20;

const CORNERS = 'attribute vec2 corner; varying vec2 at; void main() { at = vec2(corner.x, 1.0 - corner.y); gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0); }';
const MIX = `precision highp float;
varying vec2 at;
uniform sampler2D a, b, side, down, shown;
uniform float share, reach, shape;
vec2 way(vec2 p) { return (vec2(texture2D(side, p).r, texture2D(down, p).r) * 255.0 - 128.0) / 127.0 * reach * vec2(1.0, shape); }
void main() {
  vec2 p = at;
  for (int i = 0; i < 3; i++) p = at - (share - 0.5) * way(p);
  // Measured from the point itself, so that at either end the frame stands there untouched.
  vec2 v = way(p);
  float w = texture2D(shown, p).r;
  float s = w > 0.5 ? 1.0 - pow(1.0 - share, 1.0 + 8.0 * (w - 0.5)) : pow(share, 1.0 + 8.0 * (0.5 - w));
  gl_FragColor = mix(texture2D(a, at - share * v), texture2D(b, at + (1.0 - share) * v), s);
}`;

/** The card's screen, or null where there is none to have: the caller lays the frames over each other instead. */
export function openBetween(): Between | null {
  const screen = document.createElement('canvas');
  const desk = document.createElement('canvas');
  const gl = screen.getContext('webgl', { premultipliedAlpha: true, preserveDrawingBuffer: false, antialias: false });
  const pen = desk.getContext('2d');
  if (gl === null || pen === null) return null;
  const program = gl.createProgram();
  for (const [kind, text] of [
    [gl.VERTEX_SHADER, CORNERS],
    [gl.FRAGMENT_SHADER, MIX],
  ] as const) {
    const shader = gl.createShader(kind);
    if (shader === null) return null;
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (gl.getProgramParameter(program, gl.LINK_STATUS) !== true) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(gl.getAttribLocation(program, 'corner'));
  gl.vertexAttribPointer(gl.getAttribLocation(program, 'corner'), 2, gl.FLOAT, false, 0, 0);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const at = (name: string) => gl.getUniformLocation(program, name);
  ['a', 'b', 'side', 'down', 'shown'].forEach((name, i) => gl.uniform1i(at(name), i));
  const [share, reach, shape] = [at('share'), at('reach'), at('shape')];

  const kept = new Map<string, WebGLTexture>();
  /** Puts a piece on the card, once, and on the place the drawing reads it from. */
  const lay = (piece: Piece, place: number) => {
    gl.activeTexture(gl.TEXTURE0 + place);
    const known = kept.get(piece.name);
    const texture = known ?? gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    kept.delete(piece.name);
    kept.set(piece.name, texture);
    if (known !== undefined) return;
    if (desk.width !== piece.width || desk.height !== piece.height) {
      desk.width = piece.width;
      desk.height = piece.height;
    }
    pen.globalCompositeOperation = 'copy';
    pen.drawImage(piece.sheet, piece.x, piece.y, piece.width, piece.height, 0, 0, piece.width, piece.height);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, desk);
    for (const edge of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, edge, gl.CLAMP_TO_EDGE);
    for (const size of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, size, gl.LINEAR);
    if (kept.size > KEPT) {
      const [oldest, gone] = kept.entries().next().value!;
      gl.deleteTexture(gone);
      kept.delete(oldest);
    }
  };
  return {
    draw(a, b, travel, far, now) {
      if (gl.isContextLost()) return null;
      if (screen.width < a.width || screen.height < a.height) {
        screen.width = Math.max(screen.width, a.width);
        screen.height = Math.max(screen.height, a.height);
      }
      [a, b, ...travel].forEach(lay);
      gl.viewport(0, 0, a.width, a.height);
      gl.uniform1f(share, now);
      gl.uniform1f(reach, far);
      gl.uniform1f(shape, a.width / a.height);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return screen;
    },
    close: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  };
}
