// A small WebGL2 renderer made for this page: rounded blocks (instanced, lit, with soft shadows), glows and the sky.
const VS = `#version 300 es
layout(location=0) in vec3 c; layout(location=1) in vec3 n;
layout(location=2) in vec4 pr; layout(location=3) in vec4 q; layout(location=4) in vec4 hl; layout(location=5) in vec4 cg;
uniform mat4 vp, lvp; uniform vec3 L;
out vec3 N, P, lp, col, S; out vec2 uv; flat out float layer; out float glow;
vec3 rot(vec4 q, vec3 v){ return v + 2.*cross(q.xyz, cross(q.xyz, v) + q.w*v); }
void main(){
  float r = min(pr.w, min(hl.x, min(hl.y, hl.z)));
  vec3 l = c*(hl.xyz - r) + n*r;
  P = pr.xyz + rot(q, l); N = rot(q, n); lp = vec3(l.xy, n.z); uv = l.xy/hl.xy*.5+.5; uv.y = 1.-uv.y;
  col = cg.rgb; glow = cg.a; layer = hl.w;
  vec4 s = lvp*vec4(P + N*.05, 1.); S = s.xyz*.5+.5;
#ifdef DEPTH
  gl_Position = lvp*vec4(P,1.);
#else
  gl_Position = vp*vec4(P,1.);
#endif
}`;
const FS = `#version 300 es
precision highp float; precision highp sampler2DArray; precision highp sampler2DShadow;
in vec3 N, P, lp, col, S; in vec2 uv; flat in float layer; in float glow; out vec4 o;
uniform sampler2DArray tiles; uniform sampler2D face; uniform sampler2DShadow sh; uniform vec3 L, eye, fog, amb; uniform float px;
vec3 lin(vec3 c){ return c*c*(c*.305+.695); }
void main(){
  vec3 n = normalize(N), v = normalize(eye-P), b = col;
  if(layer >= 0.) b = lin(texture(tiles, vec3(clamp(uv,.012,.988), layer)).rgb);
  if(layer < -1.5 && layer > -3.5 && lp.z > .3){ float k = layer < -2.5 ? 1. : 0.; vec4 f = texture(face, vec2((uv.x+k)*.5, uv.y)); b = mix(b, lin(f.rgb), f.a); }
  float s = 0.; for(int i=-1;i<2;i++) for(int j=-1;j<2;j++) s += texture(sh, vec3(S.xy + vec2(i,j)*px*1.35, S.z-.0012)); s /= 9.;
  if(S.x<0.||S.x>1.||S.y<0.||S.y>1.) s = 1.;
  float d = max(dot(n,L),0.), w = d*s;
  vec3 up = mix(vec3(.30,.32,.46), vec3(.62,.68,.86), n.y*.5+.5) + amb*.22;
  vec3 c = b*(vec3(1.05,1.,.93)*w*.90 + up*.52);
  c += b*b*(1.-w)*.16;                                   // light coming through, so shadows stay colourful
  vec3 h = normalize(L+v), r = reflect(-v,n);
  float gloss = layer >= 0. ? .45 : layer < -3.5 ? .1 : layer < -1.5 && lp.z > .3 ? .12 : 1.;
  c += gloss*s*vec3(1.,.97,.9)*(pow(max(dot(n,h),0.),70.)*.30);
  float win = smoothstep(.72,.80,dot(r,normalize(vec3(-.35,.82,.45))))*(1.-smoothstep(.93,.97,dot(r,normalize(vec3(-.35,.82,.45)))));
  c += gloss*win*.06*vec3(.9,.95,1.);
  c += pow(1.-max(dot(n,v),0.),3.5)*(amb*.55+.06)*(.5+.5*b)*min(1.,gloss*2.);
  c = mix(c, vec3(1.5,1.08,.40), glow*(.42+.40*smoothstep(.55,.0,length(uv-.5))));
  c = mix(c, fog, smoothstep(4.,30.,-P.z)*.86);
  c = c/(1.+max(c-.8,0.)*.55);
  o = vec4(pow(max(c,0.),vec3(1./2.2)),1.);
}`;
const GV = `#version 300 es
layout(location=0) in vec2 c; layout(location=1) in vec4 ps; layout(location=2) in vec4 cl; layout(location=3) in vec2 kr;
uniform mat4 vp; out vec2 p; out vec4 k; flat out float kind;
void main(){ p=c; k=cl; kind=kr.x; float s=sin(kr.y), q=cos(kr.y); vec2 d=mat2(q,s,-s,q)*c*ps.w; gl_Position = vp*vec4(ps.xyz+vec3(d,0.),1.); }`;
const GF = `#version 300 es
precision highp float; in vec2 p; in vec4 k; flat in float kind; out vec4 o;
void main(){ float r=length(p), a = kind<.5 ? pow(max(1.-r,0.),2.4) : max(0., 1.-pow(abs(p.x),.5)-pow(abs(p.y),.5))*2.2 + pow(max(1.-r*2.6,0.),2.)*.5;
  a = min(a,1.)*k.a; o = vec4(k.rgb*a, 0.); }`;                      // no cover, only light: it adds to what is behind
const BV = `#version 300 es
layout(location=0) in vec2 c; out vec2 p; void main(){ p=c; gl_Position=vec4(c,.9999,1.); }`;
const BF = `#version 300 es
precision highp float; in vec2 p; out vec4 o; uniform vec3 a, b, g; uniform vec4 at; uniform float asp, t;
float h(vec2 q){ return fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5453); }
void main(){ vec2 q=vec2(p.x*asp,p.y);
  float y = clamp(p.y*.5+.5 + .05*sin(p.x*1.6+t*.12) + .03*sin(p.x*3.1-t*.09),0.,1.);
  vec3 c = mix(b,a,smoothstep(0.,1.,y));
  float d = length((q-at.xy)/at.z); c = mix(c, g, exp(-d*d*1.5)*at.w);
  float v = length(vec2(p.x*.8,p.y*.9)); c *= 1.-.26*smoothstep(.55,1.5,v);
  o = vec4(c + (h(gl_FragCoord.xy)-.5)/200., 1.); }`;

export function createGL(canvas, maxBlocks, maxGlows, small) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'high-performance' });
  if (!gl) return null;
  const prog = (v, f, def = '') => {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
      const x = gl.createShader(t); gl.shaderSource(x, s.replace('300 es', '300 es\n' + def)); gl.compileShader(x);
      if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x);
    }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0, k = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < k; i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
    return { p, u };
  };
  const block = prog(VS, FS), depth = prog(VS, '#version 300 es\nprecision lowp float; void main(){}', '#define DEPTH'), glow = prog(GV, GF), sky = prog(BV, BF);

  // One rounded block: every face is a grid whose outer columns bend round the edges.
  const K = small ? 2 : 3, M = 2 * K + 2, V = [], I = [];
  const par = [...Array(M)].map((_, i) => i <= K ? [-1, -Math.tan((1 - i / K) * Math.PI / 4)] : [1, Math.tan((i - K - 1) / K * Math.PI / 4)]);
  for (let ax = 0; ax < 3; ax++) for (const sg of [-1, 1]) {
    const base = V.length / 6;
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const c = [], n = []; c[ax] = sg; n[ax] = sg; const a = (ax + 1) % 3, b = (ax + 2) % 3;
      c[a] = par[i][0]; n[a] = par[i][1]; c[b] = par[j][0]; n[b] = par[j][1]; const l = Math.hypot(...n); V.push(...c, ...n.map(x => x / l));
    }
    for (let j = 0; j < M - 1; j++) for (let i = 0; i < M - 1; i++) {
      const p = base + j * M + i, t = sg > 0 ? [p, p + 1, p + M + 1, p, p + M + 1, p + M] : [p, p + M + 1, p + 1, p, p + M, p + M + 1]; I.push(...t);
    }
  }
  const buf = (d, t = gl.ARRAY_BUFFER, u = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindBuffer(t, b); gl.bufferData(t, d, u); return b; };
  const at = (l, n, st, off, div) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, st * 4, off * 4); if (div) gl.vertexAttribDivisor(l, 1); };
  const bvao = gl.createVertexArray(); gl.bindVertexArray(bvao);
  buf(new Float32Array(V)); at(0, 3, 6, 0); at(1, 3, 6, 3); buf(new Uint16Array(I), gl.ELEMENT_ARRAY_BUFFER);
  const B = new Float32Array(maxBlocks * 16), bb = buf(B.byteLength, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW); for (let i = 0; i < 4; i++) at(2 + i, 4, 16, i * 4, 1);
  const gvao = gl.createVertexArray(); gl.bindVertexArray(gvao); const quad = buf(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])); at(0, 2, 2, 0);
  const G = new Float32Array(maxGlows * 10), gb = buf(G.byteLength, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW); at(1, 4, 10, 0, 1); at(2, 4, 10, 4, 1); at(3, 2, 10, 8, 1);
  const svao = gl.createVertexArray(); gl.bindVertexArray(svao); gl.bindBuffer(gl.ARRAY_BUFFER, quad); at(0, 2, 2, 0); gl.bindVertexArray(null);

  const SM = small ? 1024 : 2048, stx = gl.createTexture(); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, stx);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SM, SM);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, stx, 0); gl.drawBuffers([gl.NONE]); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const ttx = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, ttx);
  gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA, 1, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255])); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  const ftx = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, ftx);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);

  const L = (() => { const v = [-.42, .74, .86], l = Math.hypot(...v); return v.map(x => x / l); })();
  const lvp = new Float32Array(16), vp = new Float32Array(16);
  const api = {
    gl, B, G, L,
    /** The 50 looks' blocks: a sheet of 16 x 16 tiles, 96 px each. */
    setTiles(img) {
      const S = 96, n = 250, cv = document.createElement('canvas'); cv.width = S; cv.height = S * 50; const x = cv.getContext('2d', { willReadFrequently: true });
      const tall = 50;                                     // in strips: very tall canvases fail on some phones
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, ttx); gl.deleteTexture(ttx); const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 6, gl.RGBA8, S, S, n);
      for (let k = 0; k < n; k += tall) {
        for (let i = 0; i < tall; i++) { const j = k + i; x.drawImage(img, j % 16 * S, (j / 16 | 0) * S, S, S, 0, i * S, S, S); }
        gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, k, S, S, tall, gl.RGBA, gl.UNSIGNED_BYTE, x.getImageData(0, 0, S, S * tall).data);
      }
      gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
      for (const [a, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, a, v);
      const e = gl.getExtension('EXT_texture_filter_anisotropic'); if (e) gl.texParameterf(gl.TEXTURE_2D_ARRAY, e.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    },
    setFace(cv) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, ftx); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.generateMipmap(gl.TEXTURE_2D); },
    /** W x 20 units fill the canvas at z = 0, wherever the eye (ex, ey, D) moves. */
    draw(nb, ng, W, D, ex, ey, c, time) {
      const n = 4, f = D + 50, l = (-W / 2 - ex) * n / D, r = (W / 2 - ex) * n / D, b = (-10 - ey) * n / D, t = (10 - ey) * n / D;
      const a = 2 * n / (r - l), e = 2 * n / (t - b), A = (r + l) / (r - l), E = (t + b) / (t - b), C = -(f + n) / (f - n), F = -2 * f * n / (f - n);
      vp.set([a, 0, 0, 0, 0, e, 0, 0, A, E, C, -1, -a * ex - A * D, -e * ey - E * D, -C * D + F, D]);
      // the light's view: everything within the page, z -7 to 9
      const z = L, x = (() => { const v = [z[2], 0, -z[0]], q = Math.hypot(...v); return v.map(k => k / q); })(), y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
      const ex2 = [x, y, z].map(k => { const m = Math.abs(k[0]) * (W / 2 + 1) + Math.abs(k[1]) * 10.5 + Math.abs(k[2]) * 8; return [k[2] * 1, m]; });
      const row = [x, y, z.map(k => -k)], q = [ex2[0], ex2[1], [-ex2[2][0], ex2[2][1]]];
      for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) lvp[j * 4 + i] = row[i][j] / q[i][1]; lvp[12 + i] = -q[i][0] / q[i][1]; } lvp[15] = 1;
      gl.bindBuffer(gl.ARRAY_BUFFER, bb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, B, 0, nb * 16);
      gl.enable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, SM, SM); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindVertexArray(bvao); gl.useProgram(depth.p); gl.uniformMatrix4fv(depth.u.lvp, false, lvp); gl.drawElementsInstanced(gl.TRIANGLES, I.length, gl.UNSIGNED_SHORT, 0, nb);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.clear(gl.DEPTH_BUFFER_BIT); gl.bindTexture(gl.TEXTURE_2D, stx);
      const u = block.u; gl.useProgram(block.p); gl.uniformMatrix4fv(u.vp, false, vp); gl.uniformMatrix4fv(u.lvp, false, lvp);
      gl.uniform1i(u.tiles, 0); gl.uniform1i(u.face, 1); gl.uniform1i(u.sh, 2); gl.uniform1f(u.px, 1 / SM); gl.uniform3fv(u.L, L); gl.uniform3f(u.eye, ex, ey, D);
      const ln = k => k.map(v => Math.pow(v, 2.2)); gl.uniform3fv(u.fog, ln(c.b.map((v, i) => v * .45 + c.a[i] * .55))); gl.uniform3fv(u.amb, ln(c.g));
      gl.drawElementsInstanced(gl.TRIANGLES, I.length, gl.UNSIGNED_SHORT, 0, nb);
      gl.bindVertexArray(svao); gl.useProgram(sky.p); gl.depthFunc(gl.LEQUAL); gl.depthMask(false); gl.disable(gl.CULL_FACE);
      gl.uniform3fv(sky.u.a, c.a); gl.uniform3fv(sky.u.b, c.b); gl.uniform3fv(sky.u.g, c.g); gl.uniform4fv(sky.u.at, c.at); gl.uniform1f(sky.u.asp, W / 20); gl.uniform1f(sky.u.t, time); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (ng) {
        gl.bindVertexArray(gvao); gl.bindBuffer(gl.ARRAY_BUFFER, gb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, G, 0, ng * 10); gl.useProgram(glow.p); gl.uniformMatrix4fv(glow.u.vp, false, vp);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, ng);
      }
      gl.bindVertexArray(null);
    },
  };
  return api;
}
