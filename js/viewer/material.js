import { Color, DoubleSide, FrontSide, GreaterDepth, LessEqualDepth, ShaderMaterial } from '../../vendor/three/three.min.js';

const vertexShader = /* glsl */`
attribute float partIndex;
uniform sampler2D uState;
uniform vec3 uUp;
varying vec3 vNormal;
varying vec3 vView;
varying vec4 vColor;
void main() {
  int i = int(partIndex + 0.5);
  vColor = texelFetch(uState, ivec2(i & 255, i >> 8), 0);
  if (vColor.a < 0.002) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vColor.rgb = pow(vColor.rgb, vec3(2.2));
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vNormal = mat3(viewMatrix) * normal.xyz;
  vView = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;

// Světlo drží s kamerou, „nahoře“ zůstává nahoře. Ztmavený obrys napodobuje kresbu v tištěném atlasu.
const fragmentShader = /* glsl */`
uniform float uOpacity;
uniform vec3 uUp;
varying vec3 vNormal;
varying vec3 vView;
varying vec4 vColor;
void main() {
  #ifdef DEPTH_ONLY
  gl_FragColor = vec4(0.0);
  #else
  vec3 n = normalize(vNormal);
  vec3 v = normalize(vView);
  if (dot(n, v) < 0.0 && !gl_FrontFacing) n = -n;
  float marked = step(vColor.a, 0.9);
  float sky = dot(n, uUp) * 0.5 + 0.5;
  vec3 light = mix(vec3(0.24, 0.205, 0.22), vec3(0.47, 0.50, 0.55), sky);
  light += vec3(0.80, 0.76, 0.70) * max(dot(n, normalize(vec3(-0.5, 0.6, 0.62))), 0.0);
  light += vec3(0.13, 0.16, 0.20) * max(dot(n, normalize(vec3(0.8, -0.1, 0.35))), 0.0);
  float facing = clamp(dot(n, v), 0.0, 1.0);
  float rim = pow(1.0 - facing, 2.2);
  vec3 c = vColor.rgb * light * (1.0 - 0.6 * rim);
  vec3 h = normalize(normalize(vec3(-0.5, 0.6, 0.62)) + v);
  c += vec3(0.07) * pow(max(dot(n, h), 0.0), 28.0);
  c = mix(c, vColor.rgb * (0.5 + 0.6 * light), marked * 0.3);
  gl_FragColor = vec4(c, mix(uOpacity, 1.0, marked));
  #include <colorspace_fragment>
  #endif
}`;

const ghostFragment = /* glsl */`
uniform vec3 uColor;
varying vec3 vNormal;
varying vec3 vView;
varying vec4 vColor;
void main() {
  float facing = abs(dot(normalize(vNormal), normalize(vView)));
  gl_FragColor = vec4(uColor * (0.75 + 0.45 * facing), 0.46 + 0.4 * pow(1.0 - facing, 2.0));
  #include <colorspace_fragment>
}`;

export function createMaterials(state, up) {
  const uniforms = { uState: { value: state }, uUp: { value: up }, uOpacity: { value: 1 } };
  const solid = new ShaderMaterial({ uniforms, vertexShader, fragmentShader, side: DoubleSide, depthFunc: LessEqualDepth });
  const depth = new ShaderMaterial({ uniforms, vertexShader, fragmentShader, side: DoubleSide, defines: { DEPTH_ONLY: '' }, colorWrite: false });
  return { solid, depth, uniforms };
}

/** Kreslí jen zakryté kusy vybrané části, takže je poznat, kde leží. */
export function createGhostMaterial(state, up, color) {
  return new ShaderMaterial({
    uniforms: { uState: { value: state }, uUp: { value: up }, uColor: { value: new Color(color) } },
    vertexShader, fragmentShader: ghostFragment, side: FrontSide,
    transparent: true, depthWrite: false, depthFunc: GreaterDepth,
  });
}
