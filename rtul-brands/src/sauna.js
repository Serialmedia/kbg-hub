/* ------------------------------------------------------------------
   The sauna behind the glass
   Drawn, not photographed, and alive: planks, a corner lamp, two benches lit from below, a bucket and ladle, and a stove full of hot
   stones. The stones breathe and steam rises from them. Sweep a hand across them and they hiss.

     data-sauna="room"    the whole scene (the hero)
     data-sauna="wall"    only its planks and lamplight, and it keeps still (behind another headline)

   Everything is measured in units of 1/440 of the band's height, from its right-hand edge, so it sits the same on a phone and on a wide
   screen. Three layers: the room, the heat in the stones, and the steam (WebGL). It only moves while it is on screen, and not at all for
   visitors who ask for less motion. The fog in front of it is src/glass.js.
   ------------------------------------------------------------------ */
import { clamp, now, reduceMotion } from './glass.js';

const doc = document, win = window;
const UNITS = 440, TEMPO = 30;                                               // frames a second: plenty for steam, easy on a phone
const DARK = [4, 27, 32], WALL = [11, 62, 68], SEAM = [2, 17, 21], SHINE = [176, 230, 224];
const BOARD = [18, 84, 89], BOARD_LIT = [76, 164, 158], BOARD_TOP = [40, 126, 127];
const LAMP = [206, 246, 236], LAMPLIGHT = [74, 172, 168], STRIP = [255, 184, 108];
const STONE = [138, 160, 156], STONE_DARK = [10, 38, 44], IRON = [3, 21, 25], IRON_LIT = [84, 122, 118];
const EMBER = [255, 138, 52], EMBERLIGHT = [214, 104, 40], STEAM = [0.93, 0.965, 0.95];

const TOP = 268, FOOT = 420;                                                 // the stove
const stoveAt = (W) => W - 54;
const cornerAt = (W) => W - (W < 400 ? 75 : 86);                             // closer to the edge on most phones, so the lamp stays clear of the headline

const rgba = ([r, g, b], a = 1) => `rgba(${r},${g},${b},${a})`;
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
function seeded(seed) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }

/* ---- Drawing the room, once for every size ---- */

/** Light falling on what is there already. */
function shine(ctx, x, y, r, colour, strength, squash = 1) {
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.translate(x, y);
  ctx.scale(1, squash);
  const light = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  for (const [at, share] of [[0, 1], [0.35, 0.5], [0.7, 0.13], [1, 0]]) light.addColorStop(at, rgba(colour, strength * share));
  ctx.fillStyle = light;
  ctx.fillRect(-r, -r, 2 * r, 2 * r);
  ctx.restore();
}
function shape(ctx, points, fill) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}
function line(ctx, x0, y0, x1, y1, colour, width) {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.stroke();
}
const along = (ctx, x0, x1, from, to) => { const g = ctx.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, rgba(from)); g.addColorStop(1, rgba(to)); return g; };

/** Long, slow grain along a board. */
function grain(ctx, x0, x1, y, h, rand, n) {
  for (let i = 0; i < n; i++) {
    const at = y + 3 + rand() * (h - 6), from = x0 - 200 + rand() * (x1 - x0 + 200), long = 200 + rand() * 420, bend = (rand() - 0.5) * 4;
    ctx.beginPath();
    ctx.moveTo(from, at);
    ctx.quadraticCurveTo(from + long / 2, at + bend, from + long, at + bend * 0.3);
    ctx.strokeStyle = rgba(SHINE, 0.012 + rand() * 0.028);
    ctx.lineWidth = 0.5 + rand() * 1.1;
    ctx.stroke();
  }
}

function stone(ctx, x, y, rx, ry, turn, rand, light) {
  const n = 9, points = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, j = 0.88 + rand() * 0.2; points.push([Math.cos(a) * rx * j, Math.sin(a) * ry * j]); }
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.beginPath();
  points.forEach(([ax, ay], i) => {
    const [bx, by] = points[(i + 1) % n], [zx, zy] = points[(i + n - 1) % n];
    if (!i) ctx.moveTo((zx + ax) / 2, (zy + ay) / 2);
    ctx.quadraticCurveTo(ax, ay, (ax + bx) / 2, (ay + by) / 2);
  });
  ctx.closePath();
  const round = ctx.createRadialGradient(-rx * 0.25, -ry * 0.55, 0, 0, 0, rx * 1.15);
  round.addColorStop(0, rgba(mix(STONE_DARK, STONE, light)));
  round.addColorStop(0.55, rgba(mix(STONE_DARK, STONE, light * 0.55)));
  round.addColorStop(1, rgba(STONE_DARK));
  ctx.fillStyle = round;
  ctx.fill();
  ctx.restore();
}

/** A bench: its top seen from slightly above, a front board, and an amber light under its lip. */
function bench(ctx, W, right, y, depth, front, slats, drop, rand) {
  const lip = y + depth + front, slope = depth * 1.1, end = right - 10;
  const shade = ctx.createLinearGradient(0, lip, 0, lip + drop);
  shade.addColorStop(0, rgba(mix(DARK, WALL, 0.25)));
  shade.addColorStop(1, rgba(SEAM));
  ctx.fillStyle = shade;
  ctx.fillRect(-10, lip, end + 10, drop);
  ctx.save();
  ctx.beginPath();
  ctx.rect(-10, lip, end + 10, drop);
  ctx.clip();
  const fall = ctx.createLinearGradient(0, lip, 0, lip + drop);
  for (const [at, strength] of [[0, 0.72], [0.14, 0.34], [0.42, 0.1], [0.8, 0.015], [1, 0]]) fall.addColorStop(at, rgba(STRIP, strength));
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = fall;
  ctx.fillRect(-10, lip, end + 10, drop);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = rgba(SEAM, 0.2);
  for (let x = end - 8; x > -20; x -= 13) ctx.fillRect(x, lip, 1.4, drop);
  ctx.restore();
  line(ctx, -10, lip + 0.8, end - 2, lip + 0.8, rgba(STRIP, 0.95), 1.5);

  shape(ctx, [[-10, y], [right - slope, y], [right, y + depth], [-10, y + depth]], along(ctx, right - 460, right, mix(DARK, BOARD_TOP, 0.34), mix(BOARD_TOP, BOARD_LIT, 0.55)));
  for (let i = 1; i < slats; i++) { const f = Math.pow(i / slats, 1.25); line(ctx, -10, y + depth * f, right - slope * (1 - f), y + depth * f, rgba(SEAM, 0.6), 1); }
  ctx.fillStyle = along(ctx, right - 460, right, mix(DARK, BOARD, 0.42), BOARD);
  ctx.fillRect(-10, y + depth, right + 10, front);
  grain(ctx, 0, right - 80, y + depth, front, rand, Math.round(5 + W / 80));
  line(ctx, -10, y + depth + 0.7, right, y + depth + 0.7, rgba(BOARD_LIT, 0.75), 1.3);
  ctx.save();
  ctx.beginPath();
  ctx.rect(-10, y + depth, right + 10, front);
  ctx.clip();
  shine(ctx, right, y + depth, 180, LAMPLIGHT, 0.34, 0.5);
  ctx.restore();
}

function bucket(ctx, x, y) {
  ctx.save();
  ctx.globalAlpha = 0.5;
  shape(ctx, [[x - 21, y - 1], [x + 18, y - 1], [x + 10, y + 4], [x - 32, y + 4]], rgba(SEAM));      // its shadow
  ctx.globalAlpha = 1;
  ctx.lineCap = 'round';
  line(ctx, x - 2, y - 26, x - 30, y - 64, rgba(mix(BOARD, BOARD_LIT, 0.9)), 3.4);                   // the ladle
  line(ctx, x - 3, y - 27, x - 31, y - 65, rgba(SHINE, 0.28), 1);
  ctx.restore();
  const wood = ctx.createLinearGradient(x - 19, 0, x + 19, 0);
  wood.addColorStop(0, rgba(mix(DARK, BOARD, 0.9)));
  wood.addColorStop(0.62, rgba(BOARD_LIT));
  wood.addColorStop(1, rgba(mix(BOARD, BOARD_LIT, 0.45)));
  shape(ctx, [[x - 19, y - 32], [x + 19, y - 32], [x + 15.5, y], [x - 15.5, y]], wood);
  for (const f of [-0.62, -0.22, 0.2, 0.6]) line(ctx, x + f * 19, y - 32, x + f * 15.5, y, rgba(SEAM, 0.42), 1);
  for (const [at, half] of [[y - 25, 18.3], [y - 8, 16.4]]) {
    ctx.fillStyle = rgba(IRON, 0.82);
    ctx.fillRect(x - half, at, 2 * half, 3.2);
    ctx.fillStyle = rgba(SHINE, 0.2);
    ctx.fillRect(x + 2, at, half * 0.6, 1);
  }
  ctx.beginPath();
  ctx.ellipse(x, y - 32, 19, 3.6, 0, 0, Math.PI * 2);
  ctx.fillStyle = rgba(mix(DARK, BOARD, 0.5));
  ctx.fill();
  ctx.strokeStyle = rgba(BOARD_LIT, 0.9);
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

/** A light in the corner, behind wooden slats. */
function lamp(ctx, x) {
  const y = 46, h = 74, wood = rgba(mix(DARK, BOARD, 0.87));
  shape(ctx, [[x - 20, y], [x + 22, y - 4], [x + 18, y + h], [x - 16, y + h - 3]], rgba(LAMP, 0.95));
  shine(ctx, x, y + h * 0.5, 60, LAMP, 0.55);
  for (let i = 0; i <= 6; i++) {
    const f = i / 6, top = x - 21 + f * 44, foot = x - 17 + f * 36;
    shape(ctx, [[top - 2.5, y - 2 - f * 3], [top + 2.5, y - 2 - f * 3], [foot + 2, y + h], [foot - 2, y + h]], wood);
  }
  for (const [at, left, right] of [[y - 5, -25, 27], [y + h - 2, -20, 22]]) shape(ctx, [[x + left, at], [x + right, at - 3], [x + right, at + 3.4], [x + left, at + 5]], wood);
}

/** A cage of stones. Returns where the ones inside are, for the heat between them. */
function stove(ctx, W, rand) {
  const cx = stoveAt(W), x0 = cx - 34, x1 = cx + 34, inside = [];
  ctx.save();
  ctx.globalAlpha = 0.6;
  ctx.beginPath();
  ctx.ellipse(cx - 6, FOOT + 3, 50, 7, 0, 0, Math.PI * 2);
  ctx.fillStyle = rgba(SEAM);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = rgba(IRON);
  ctx.fillRect(x0, TOP - 2, x1 - x0, FOOT - TOP + 2);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0 + 2, TOP - 30, x1 - x0 - 4, FOOT - TOP + 26);
  ctx.clip();
  for (let y = FOOT - 10, row = 0; y > TOP - 6; y -= 13.5, row++) for (let x = x0 + 3 + (row % 2) * 7; x < x1 + 6; x += 15) {
    const up = clamp((FOOT - y) / (FOOT - TOP), 0, 1);
    inside.push([x, y]);
    stone(ctx, x + (rand() - 0.5) * 3, y + (rand() - 0.5) * 3, 8.4 + rand() * 1.6, 6.6 + rand() * 1.4, (rand() - 0.5) * 0.9, rand, 0.2 + 0.46 * up * up);
  }
  ctx.restore();
  for (const [dx, dy, rx, ry] of [[-24, -3, 12, 8], [-5, -5, 13, 9], [16, -4, 12.5, 8.6], [29, -1, 9, 7], [-15, -13, 11.5, 8], [6, -15, 12.5, 8.4], [21, -11, 9.5, 7], [-3, -22, 10.5, 7]]) stone(ctx, cx + dx, TOP + dy, rx, ry, (rand() - 0.5) * 0.7, rand, 0.94);
  const rail = (y, h, over, light) => { ctx.fillStyle = rgba(IRON, 0.94); ctx.fillRect(x0 - over, y, x1 - x0 + 2 * over, h); ctx.fillStyle = rgba(IRON_LIT, light); ctx.fillRect(x0 - over, y, x1 - x0 + 2 * over, 1.1); };
  for (let y = TOP + 6; y < FOOT - 4; y += 19) rail(y, 4.4, 2, 0.55);
  for (const x of [x0 - 2, cx - 2.2, x1 - 2]) {
    const bar = ctx.createLinearGradient(x, 0, x + 4.4, 0);
    bar.addColorStop(0, rgba(IRON_LIT, 0.9));
    bar.addColorStop(0.45, rgba(IRON));
    ctx.fillStyle = bar;
    ctx.fillRect(x, TOP + 1, 4.4, FOOT - TOP - 1);
  }
  rail(FOOT - 5, 6, 4, 0.5);
  return inside;
}

/** The parts that never move. Returns where the stones inside the stove are. */
function drawRoom(ctx, W, whole) {
  const H = UNITS, PLANK = 27.2, EYE = 196, FLOOR = 392, rand = seeded(29), corner = whole ? cornerAt(W) : W + 1;

  const back = ctx.createLinearGradient(0, 0, W, 0);
  back.addColorStop(0, rgba(DARK));
  back.addColorStop(clamp(1 - 330 / W, 0.12, 0.7), rgba(mix(DARK, WALL, 0.62)));
  back.addColorStop(1, rgba(WALL));
  ctx.fillStyle = back;
  ctx.fillRect(0, 0, W, H);
  for (let y = -6, i = 0; y < H; y += PLANK, i++) {
    ctx.fillStyle = rgba(i % 2 ? SHINE : SEAM, i % 2 ? 0.012 + rand() * 0.02 : 0.03 + rand() * 0.07);
    ctx.fillRect(0, y, corner, PLANK);
    grain(ctx, -100, corner, y, PLANK, rand, Math.round(3 + W / 150));
  }
  for (let y = -6; y < H; y += PLANK) { line(ctx, 0, y, corner, y, rgba(SEAM, 0.7), 1.3); line(ctx, 0, y + 1.2, corner, y + 1.2, rgba(SHINE, 0.075), 0.8); }
  if (!whole) { shine(ctx, W * 0.86, 40, 330, LAMPLIGHT, 0.5, 0.8); return null; }

  // the wall beside the stove, turned towards us
  const away = (y) => EYE + (y - EYE) * 1.46;
  shape(ctx, [[corner, 0], [W, away(0)], [W, H], [corner, H]], rgba(mix(DARK, WALL, 0.74)));
  ctx.save();
  ctx.beginPath();
  ctx.rect(corner, 0, W - corner, H);
  ctx.clip();
  for (let y = -60; y < H + 40; y += PLANK) { line(ctx, corner, y, W, away(y), rgba(SEAM, 0.72), 1.4); line(ctx, corner, y + 1.3, W, away(y) + 1.6, rgba(SHINE, 0.08), 0.8); }
  ctx.restore();
  const crease = ctx.createLinearGradient(corner - 26, 0, corner + 16, 0);
  for (const [at, strength] of [[0, 0], [0.62, 0.46], [0.64, 0.2], [1, 0]]) crease.addColorStop(at, rgba(SEAM, strength));
  ctx.fillStyle = crease;
  ctx.fillRect(corner - 26, 0, 42, H);
  shine(ctx, corner, 74, 250, LAMPLIGHT, 0.78, 0.95);
  shine(ctx, corner, 82, 96, LAMP, 0.42);

  // the floor: duckboards running towards us
  const ground = ctx.createLinearGradient(0, FLOOR, 0, H);
  ground.addColorStop(0, rgba(mix(DARK, WALL, 0.2)));
  ground.addColorStop(1, rgba(mix(DARK, WALL, 0.75)));
  shape(ctx, [[0, FLOOR], [corner, FLOOR], [W, away(FLOOR)], [W, H], [0, H]], ground);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, FLOOR, W, H - FLOOR);
  ctx.clip();
  for (let x = -W; x < 2 * W; x += 25) line(ctx, x, FLOOR, W * 0.62 + (x - W * 0.62) * 1.75, H + 16, rgba(SEAM, 0.6), 1.5);
  ctx.restore();

  bench(ctx, W, W - 126, 299, 11, 16, 4, 28, rand);
  bench(ctx, W, W - 108, 352, 18, 19, 5, 23, rand);
  bucket(ctx, W - 158, 364);
  lamp(ctx, corner);
  return stove(ctx, W, rand);
}

/** The heat between the stones, and its light on everything near: a layer of its own, because it breathes. */
function drawHeat(ctx, W, inside) {
  const cx = stoveAt(W), rand = seeded(7);
  const warm = (x, y, r, colour, strength, middle, squash = 1) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, squash);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, rgba(colour, strength));
    g.addColorStop(middle, rgba(colour, strength * 0.45));
    g.addColorStop(1, rgba(colour, 0));
    ctx.fillStyle = g;
    ctx.fillRect(-r, -r, 2 * r, 2 * r);
    ctx.restore();
  };
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx - 32, TOP - 6, 64, FOOT - TOP);
  ctx.clip();
  for (const [x, y] of inside) {
    const deep = clamp((y - TOP) / (FOOT - TOP), 0, 1);
    warm(x + 7.5, y + 6, 5 + rand() * 4.5, EMBER, 0.95 * (0.16 + 0.84 * Math.sin(Math.PI * clamp(deep * 0.86 + 0.18, 0, 1))), 0.45);
  }
  ctx.restore();
  warm(cx, TOP + 78, 128, EMBERLIGHT, 0.5, 0.4, 1.05);
  warm(cx - 20, FOOT + 6, 130, EMBERLIGHT, 0.34, 0.4, 0.32);
}

/* ---- The steam: noise folded over itself. It rises from the stones, and spreads out under the ceiling ---- */

const VERTEX = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const FRAGMENT = `precision highp float;
uniform vec2 size,from;uniform float unit,time,puff;uniform vec3 tint;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*noise(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s;}
void main(){
vec2 at=vec2(gl_FragCoord.x,size.y-gl_FragCoord.y)/unit;
float W=size.x/unit,t=time*.42,a=0.,up=from.y-at.y,h=max(up,0.);
float lean=-h*.03-h*h*.00035+sin(h*.021-t*1.5)*h*.085+sin(h*.047-t*2.6+1.3)*h*.022;
float dx=(at.x-from.x-lean)/(19.+h*.30+puff*h*.10);
if(up>-8.&&abs(dx)<2.3){
vec2 q=vec2(dx*1.25,h*.0155-t*1.15);
vec2 fold=vec2(fbm(q*1.6+vec2(0.,-t*.35)),fbm(q*1.6+vec2(5.2,1.3-t*.25)));
float body=exp(-dx*dx*1.9);
float wisps=smoothstep(.30,1.02,fbm(q*1.35+fold*1.55+vec2(0.,-t*.5))*body*1.30+body*.10);
a+=wisps*smoothstep(-6.,26.,up)*(1.-smoothstep(150.,300.,h)*.72)*(.66+puff*.5);
}
if(abs(at.x-from.x)<44.&&abs(at.y-from.y)<34.)a+=exp(-pow((at.y-from.y-2.)/11.,2.))*smoothstep(44.,8.,abs(at.x-from.x))*smoothstep(.42,.8,fbm(at*.055+vec2(0.,t*1.6)))*.34;
vec2 r=vec2(at.x*.0062+t*.16,at.y*.0125+t*.05);
float side=mix(.22,1.,smoothstep(W-230.,W-50.,at.x)),haze=fbm(r+vec2(fbm(r*1.9+t*.13),fbm(r*1.7-t*.1))*1.25);
a+=(smoothstep(.36,1.,haze)*smoothstep(170.,0.,at.y)*(.24+puff*.2)+smoothstep(.5,.95,haze)*.07)*side;
a=clamp(a,0.,.74)*mix(.34,1.,smoothstep(W-190.,W-84.,at.x));
gl_FragColor=vec4(tint*a,a);
}`;

/** Returns what draws one moment of it, or null where there is no WebGL. */
function steamer(canvas) {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) { const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); gl.attachShader(program, s); }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  const at = {};
  for (const name of ['size', 'from', 'unit', 'time', 'puff', 'tint']) at[name] = gl.getUniformLocation(program, name);
  gl.uniform3f(at.tint, ...STEAM);
  return (time, puff, unit) => {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(at.size, canvas.width, canvas.height);
    gl.uniform2f(at.from, stoveAt(canvas.width / unit), TOP - 18);
    gl.uniform1f(at.unit, unit);
    gl.uniform1f(at.time, time);
    gl.uniform1f(at.puff, puff);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

/** Without WebGL: a plume that hangs still. */
function stillSteam(ctx, W) {
  for (let i = 0; i < 15; i++) {
    const x = stoveAt(W) + Math.sin(i * 1.3) * i * 1.5, y = TOP - 20 - i * 16, r = 11 + i * 3.4, puff = ctx.createRadialGradient(x, y, 0, x, y, r);
    puff.addColorStop(0, 'rgba(236,246,242,0.2)');
    puff.addColorStop(1, 'rgba(236,246,242,0)');
    ctx.fillStyle = puff;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
}

/* ---- Putting it together ---- */

class Sauna {
  constructor(zone) {
    this.zone = zone;
    this.whole = zone.getAttribute('data-sauna') === 'room';
    const box = doc.createElement('div'), canvas = () => box.appendChild(doc.createElement('canvas'));
    box.className = 'sauna';
    box.setAttribute('aria-hidden', 'true');
    this.room = canvas();
    this.ctx = this.room.getContext('2d');
    if (!this.ctx) throw new Error('Canvas is not available');
    if (this.whole) {
      this.still = doc.createElement('canvas');
      this.heat = doc.createElement('canvas');
      this.mist = canvas();
      this.steam = steamer(this.mist);
      this.mist.addEventListener('webglcontextlost', (event) => { event.preventDefault(); this.steam = null; });
      this.mist.addEventListener('webglcontextrestored', () => { this.steam = steamer(this.mist); this.build(); });
      zone.addEventListener('pointermove', (event) => this.touch(event));
      zone.addEventListener('pointerdown', (event) => this.touch(event));
      // What shows through the glass while it is steamed up: the lamp and the stove, far out of focus (src/glass.js paints them).
      zone.lights = (w, h) => { const k = h / UNITS, W = w / k; return [[cornerAt(W) * k, 92 * k, 78 * k, [255, 255, 255], 0.5], [(stoveAt(W) - 2) * k, 326 * k, 100 * k, EMBER, 0.27]]; };
    }
    zone.insertBefore(box, zone.firstChild);
    this.time = 7;                   // seconds; started part-way in, so there is steam from the first moment
    this.pour = this.time + 5.5;     // every so often someone pours water on the stones
    this.puff = 0;
    this.hiss = false;
    this.shown = !('IntersectionObserver' in win);
    this.last = 0;
    this.frame = 0;
    this.build();
    if (!this.shown) new IntersectionObserver((entries) => { this.shown = entries[entries.length - 1].isIntersecting; this.wake(); }, { rootMargin: '40px' }).observe(zone);
    if ('ResizeObserver' in win) new ResizeObserver(() => this.fit()).observe(zone); else win.addEventListener('resize', () => this.fit());
    this.wake();
  }

  fit() {
    const { width, height } = this.zone.getBoundingClientRect();
    if (width && (Math.abs(width - this.w) > 0.5 || Math.abs(height - this.h) > 0.5)) { this.build(); this.wake(); }
  }

  /** Draw everything that stays put, at the current size. */
  build() {
    const { width: w, height: h } = this.zone.getBoundingClientRect();
    if (w < 1 || h < 1) { this.w = this.h = 0; return; }
    this.w = w;
    this.h = h;
    this.unit = h / UNITS;
    const W = w / this.unit, dots = Math.min(win.devicePixelRatio || 1, w > 1600 ? 1.25 : w > 900 ? 1.5 : 2);
    const sheet = (canvas) => { canvas.width = Math.round(w * dots); canvas.height = Math.round(h * dots); const ctx = canvas.getContext('2d'); ctx.setTransform(this.unit * dots, 0, 0, this.unit * dots, 0, 0); return ctx; };
    if (!this.whole) { drawRoom(sheet(this.room), W, false); return; }
    const still = sheet(this.still), inside = drawRoom(still, W, true);
    if (!this.steam) stillSteam(still, W);
    drawHeat(sheet(this.heat), W, inside);
    this.room.width = this.still.width;
    this.room.height = this.still.height;
    const fine = w > 900 ? 0.62 : 0.85;                                     // steam is soft: it does not need every pixel
    this.mist.width = Math.round(w * fine);
    this.mist.height = Math.round(h * fine);
    this.mistUnit = this.unit * fine;
    this.ctx.drawImage(this.still, 0, 0);
    this.paint();
  }

  paint() {
    const t = this.time, ctx = this.ctx, breath = 0.8 + 0.1 * Math.sin(t * 1.7) + 0.07 * Math.sin(t * 4.3 + 1) + 0.03 * Math.sin(t * 9.1);
    // only the corner with the stove changes
    const x = Math.max(0, Math.floor(this.room.width - 214 * (this.room.height / UNITS))), y = Math.floor(this.room.height * 0.44), w = this.room.width - x, h = this.room.height - y;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(this.still, x, y, w, h, x, y, w, h);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = clamp(breath + this.puff * 0.25, 0, 1);
    ctx.drawImage(this.heat, x, y, w, h, x, y, w, h);
    if (this.steam) this.steam(t, this.puff, this.mistUnit);
  }

  /** A hand over the stones: they hiss. */
  touch(event) {
    if (!this.w || this.puff > 0.25) return;
    const box = this.zone.getBoundingClientRect(), x = (event.clientX - box.left) / this.unit, y = (event.clientY - box.top) / this.unit;
    if (Math.abs(x - stoveAt(this.w / this.unit)) < 52 && y > TOP - 50 && y < FOOT) this.hiss = true;
  }

  wake() {
    if (this.whole && this.shown && this.w && !this.frame && !reduceMotion.matches) this.frame = win.requestAnimationFrame(() => this.tick());
  }

  tick() {
    this.frame = 0;
    if (!this.shown) { this.last = 0; return; }
    const at = now(), past = this.last ? (at - this.last) / 1000 : 0;
    if (this.last && past < 0.9 / TEMPO) { this.wake(); return; }
    this.last = at;
    const step = Math.min(past, 0.1);
    this.time += step;
    if (this.time > this.pour) { this.hiss = true; this.pour = this.time + 9 + Math.random() * 4; }
    if (this.hiss) { this.puff = Math.min(1, this.puff + step * 1.5); if (this.puff === 1) this.hiss = false; } else this.puff = Math.max(0, this.puff - step * 0.24);
    this.paint();
    this.wake();
  }
}

/** Heat up every sauna in root. Where it can't be drawn, the glass has its plain, dark room behind it. */
export function heatUp(root) {
  root.querySelectorAll('[data-sauna]').forEach((zone) => {
    if (zone.querySelector('.sauna')) return;
    try { new Sauna(zone); } catch (error) { /* plain glass */ }
  });
}
