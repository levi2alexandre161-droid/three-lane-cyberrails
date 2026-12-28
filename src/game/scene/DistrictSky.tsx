import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  BackSide, Color, DataTexture, NearestFilter, RepeatWrapping, RGBAFormat, Vector3, type Mesh,
} from "three";
import type { DistrictTheme } from "./DistrictScenery";

const atmosphere = {
  station: { zenith: "#4ea5d8", cloud: "#fffcdf", sun: "#fff2b9", cover: 0.76, height: 0.36 },
  future: { zenith: "#226bcf", cloud: "#e6f6ff", sun: "#e6f8ff", cover: 0.61, height: 0.31 },
  desert: { zenith: "#ce7542", cloud: "#ffe2aa", sun: "#ffd380", cover: 0.49, height: 0.19 },
  natal: { zenith: "#2d527f", cloud: "#d5eaff", sun: "#e8f5ff", cover: 0.7, height: 0.32 },
} as const;

const vertexShader = `
varying vec3 vDirection;
void main() {
  vDirection = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position.z = gl_Position.w;
}
`;

const fragmentShader = `
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uCloud;
uniform vec3 uSun;
uniform vec3 uStorm;
uniform vec3 uLightDirection;
uniform sampler2D uCloudMap;
uniform float uCover;
uniform float uDrift;
uniform float uStormBlend;
uniform float uSnowMoon;
varying vec3 vDirection;
void main() {
  vec3 direction = normalize(vDirection);
  float height = max(0.0, direction.y);
  vec3 sky = mix(uHorizon, uZenith, smoothstep(-0.05, 0.67, height));
  float towardLight = dot(direction, uLightDirection);
  float glow = pow(max(0.0, towardLight), 26.0) * mix(0.23, 0.12, uSnowMoon);
  float disc = smoothstep(0.9971, 0.9977, towardLight);
  sky = mix(sky, uSun, (glow + disc * 0.76) * (1.0 - uStormBlend));
  float azimuth = atan(direction.z, direction.x) / 6.2831853 + 0.5;
  float cloud = texture2D(uCloudMap, vec2(azimuth + uDrift, height * 1.5)).a;
  float veil = cloud * smoothstep(0.035, 0.19, height) * uCover;
  sky = mix(sky, uCloud, veil);
  sky = mix(sky, mix(uStorm, uCloud, veil * 0.35), uStormBlend * 0.88);
  gl_FragColor = vec4(sky, 1.0);
  #include <colorspace_fragment>
}
`;

// One small cloud mask shared by the whole sky. Stepped alpha preserves the pixel edges.
function cloudMask(theme: DistrictTheme) {
  const width = 256;
  const height = 96;
  const pixels = new Uint8Array(width * height * 4);
  const clusters: [number, number, number, number][] = theme === "desert"
    ? [[15, 28, 31, 7], [72, 49, 41, 7], [119, 31, 29, 8], [187, 52, 40, 9], [236, 32, 33, 6]]
    : [[16, 41, 19, 13], [55, 20, 30, 10], [96, 42, 32, 13], [140, 26, 22, 12], [181, 49, 33, 15], [221, 27, 23, 8]];
  for (const [cx, cy, radius, tall] of clusters) {
    const lobes = [[-radius * 0.49, 0, 0.60, 0.53], [0, tall * 0.29, 0.64, 0.79], [radius * 0.46, 0, 0.56, 0.61]] as const;
    for (let y = Math.max(0, cy - tall); y < cy + tall * 2; y++) {
      for (let x = Math.floor(cx - radius * 1.2); x <= cx + radius * 1.2; x++) {
        let density = 0;
        for (const [dx, dy, rx, ry] of lobes) {
          const d = Math.hypot((x - cx - dx) / (radius * rx), (y - cy - dy) / (tall * ry));
          density = Math.max(density, (1 - d) * 3.5);
        }
        const alpha = Math.max(0, Math.min(1, Math.ceil(density * 6) / 6));
        const index = (y * width + (x + width) % width) * 4 + 3;
        pixels[index] = Math.max(pixels[index] ?? 0, Math.round(alpha * 255));
      }
    }
  }
  const texture = new DataTexture(pixels, width, height, RGBAFormat);
  texture.magFilter = NearestFilter;
  texture.wrapS = RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

export function DistrictSky({ theme, horizon, storm, blend }: {
  theme: DistrictTheme;
  horizon: Color;
  storm: Color;
  blend: { current: number };
}) {
  const sky = useRef<Mesh>(null);
  const uniforms = useMemo(() => {
    const style = atmosphere[theme];
    return {
      uZenith: { value: new Color(style.zenith) },
      uHorizon: { value: horizon },
      uCloud: { value: new Color(style.cloud) },
      uSun: { value: new Color(style.sun) },
      uStorm: { value: storm },
      uLightDirection: { value: new Vector3(theme === "future" ? -0.45 : 0.47, style.height, -1).normalize() },
      uCover: { value: style.cover }, uDrift: { value: 0 }, uStormBlend: { value: 0 },
      uSnowMoon: { value: Number(theme === "natal") },
      uCloudMap: { value: cloudMask(theme) },
    };
  }, [theme, horizon, storm]);
  useEffect(() => () => uniforms.uCloudMap.value.dispose(), [uniforms]);
  useFrame(({ camera, clock }) => {
    sky.current?.position.copy(camera.position);
    uniforms.uStormBlend.value = blend.current;
    uniforms.uDrift.value = (clock.elapsedTime * 0.00042) % 1;
  });
  // Write sky color only where the opaque world left the depth buffer clear.
  return <mesh ref={sky} renderOrder={1000} frustumCulled={false}>
    <sphereGeometry args={[142, 24, 12]} />
    <shaderMaterial {...{ uniforms, vertexShader, fragmentShader }} side={BackSide}
      depthWrite={false} toneMapped={false} />
  </mesh>;
}
