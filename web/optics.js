// One optical pass over the photographic plates. Keep the HTML pictures
// underneath as the no-WebGL, reduced motion and context-loss version.
const vertex = `#version 300 es
out vec2 uv;
void main(){
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = vec2(p.x, 1.0-p.y);
  gl_Position = vec4(p*2.0-1.0,0,1);
}`;
const fragment = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D plate;
uniform vec4 frame;
uniform vec2 focus, parallax, texel;
uniform float amount, sweep, iris, cut, aspect;
float grain(vec2 v) {
  return fract(52.982 * fract(dot(v,vec2(.06711,.00584))))-.5;
}
void main(){
  vec2 q = (uv-frame.xy)/frame.zw;
  vec2 radial = (q-focus)*vec2(1.,1./aspect);
  // Approximate focal planes, keeping small details sharp near each subject.
  float far = smoothstep(.17,.66,length(radial));
  vec2 coord = q + far*parallax;
  float mist = sin(q.y*28.+q.x*6.)*.03 + sin(q.x*42.+q.y*19.)*.018;
  float edge = q.x + .26*q.y + mist - sweep;
  float glow = exp(-abs(edge)*16.)*cut;
  coord += vec2(.024,-.009)*glow;
  vec2 radius = texel*(far*1.15+iris*2.1+glow*4.);
  vec3 c = texture(plate,coord).rgb;
  if (far+iris+glow>.015){
    vec3 sides = texture(plate,coord+radius).rgb + texture(plate,coord-radius).rgb
      + texture(plate,coord+radius*vec2(1,-1)).rgb
      + texture(plate,coord+radius*vec2(-1,1)).rgb;
    c = c*.48+sides*.13;
  }
  float light = max(0.,1.-length((q-focus)*vec2(1.3,1.)));
  c *= .82 + .25*light;
  c += vec3(.31,.097,.023)*glow + .019*grain(gl_FragCoord.xy);
  float a = mix(1.,smoothstep(-.12,.12,edge),cut)*amount;
  color = vec4(c,a);
}`;

export function optics(rig) {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", {
    antialias: false,
    depth: false,
    powerPreference: "low-power",
  });
  if (!gl) return null;
  const program = gl.createProgram();
  const textures = new Map();
  const uniforms = {};
  let width, height, aspect;
  function dispose() {
    rig.classList.remove("graded");
    canvas.remove();
    for (const { texture } of textures.values()) gl.deleteTexture(texture);
    gl.deleteProgram(program);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
  for (const [kind, src] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    dispose();
    return null;
  }
  gl.useProgram(program);
  for (const name of "frame focus parallax texel amount sweep iris cut aspect".split(
    " ",
  ))
    uniforms[name] = gl.getUniformLocation(program, name);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(
    gl.SRC_ALPHA,
    gl.ONE_MINUS_SRC_ALPHA,
    gl.ONE,
    gl.ONE_MINUS_SRC_ALPHA,
  );
  canvas.addEventListener("webglcontextlost", () =>
    rig.classList.remove("graded"),
  );
  rig.append(canvas);
  function start(w, h, x, y) {
    if (width !== w || height !== h) {
      width = w;
      height = h;
      aspect = w / h;
      const ratio = Math.min(
        1.5,
        devicePixelRatio,
        Math.sqrt(2000000 / (w * h)),
      );
      canvas.width = w * ratio;
      canvas.height = h * ratio;
      gl.viewport(0, 0, canvas.width, canvas.height);
    }
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(uniforms.parallax, (x / w) * 0.88, (y / h) * 0.88);
    rig.classList.add("graded");
  }
  function layer(img, alpha, scale, x, y, anchor, fx, fy, blur, dissolve = 0) {
    if (!alpha || !img.naturalWidth || !img.complete) return;
    let entry = textures.get(img);
    if (!entry) {
      entry = { texture: gl.createTexture() };
      textures.set(img, entry);
    }
    gl.bindTexture(gl.TEXTURE_2D, entry.texture);
    if (entry.src !== img.currentSrc) {
      for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
        gl.texParameteri(gl.TEXTURE_2D, axis, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      entry.src = img.currentSrc;
    }
    const ratio = img.naturalWidth / img.naturalHeight;
    const rw = Math.max(1, ratio / aspect) * scale,
      rh = Math.max(1, aspect / ratio) * scale;
    gl.uniform4f(
      uniforms.frame,
      (1 - rw) * anchor + x / width,
      (1 - rh) * 0.5 + y / height,
      rw,
      rh,
    );
    gl.uniform2f(uniforms.focus, fx, fy);
    gl.uniform2f(uniforms.texel, 1 / img.naturalWidth, 1 / img.naturalHeight);
    gl.uniform1f(uniforms.aspect, ratio);
    gl.uniform1f(uniforms.amount, alpha);
    gl.uniform1f(uniforms.iris, blur);
    gl.uniform1f(uniforms.sweep, dissolve * 1.7 - 0.22);
    gl.uniform1f(uniforms.cut, dissolve > 0 ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  return { start, layer, dispose, available: () => !gl.isContextLost() };
}
