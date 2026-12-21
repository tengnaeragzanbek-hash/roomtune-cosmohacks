"use client";
import { Canvas, useThree, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { useState, useLayoutEffect, useEffect, useMemo } from "react";
import { CanvasTexture, SRGBColorSpace } from "three";
import { Shape, Vector2 } from "three";
import { isBox, type Point } from "./layoutModel";
import { badge, heat, overlay, type SceneProps } from "./classroom";
import type { Face } from "../engine/geometry";

type XYZ = [number, number, number];
// Keep labels in the same WebGL scene as the desks. They face the camera
// at every orbit angle and require no extra React DOM roots.
function Marker({ text, noise = false }: { text: string; noise?: boolean }) {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext("2d")!;
    ctx.beginPath();
    ctx.arc(64, 64, 57, 0, Math.PI * 2);
    ctx.fillStyle = noise ? "#f72944" : "#163ce9";
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = "white";
    ctx.stroke();
    ctx.fillStyle = "white";
    ctx.font = "bold 68px Segoe UI Symbol, Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (text === "≋") {
      ctx.lineWidth = 7;
      for (const offset of [-18, 0, 18]) {
        ctx.beginPath();
        ctx.moveTo(30, 64 + offset);
        ctx.bezierCurveTo(51, 36 + offset, 77, 92 + offset, 98, 64 + offset);
        ctx.stroke();
      }
    } else if (text === "✣") {
      ctx.translate(64, 64);
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        ctx.ellipse(20, 6, 18, 10, 0.4, 0, 2 * Math.PI);
        ctx.fill();
      }
    } else ctx.fillText(text, 64, 65);
    const t = new CanvasTexture(canvas);
    t.colorSpace = SRGBColorSpace;
    return t;
  }, [text, noise]);
  useEffect(() => () => texture.dispose(), [texture]);
  const side = noise ? 0.71 : 0.57;
  return (
    <sprite scale={[side, side, 1]} renderOrder={100} position={[0, noise ? 0 : 1.04, 0]}>
      <spriteMaterial map={texture} depthTest={false} depthWrite={false} />
    </sprite>
  );
}
function Box({
  at,
  size,
  color,
  opacity = 1,
}: {
  at: XYZ;
  size: XYZ;
  color: string;
  opacity?: number;
}) {
  return (
    <mesh position={at} castShadow={opacity === 1} receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial
        color={color}
        roughness={0.83}
        transparent={opacity < 1}
        opacity={opacity}
        depthWrite={opacity === 1}
      />
    </mesh>
  );
}
const steel = "#303746",
  trim = "#73859b",
  white = "#f8fcff",
  wood = "#ffcc80";
function Desk({ p, i }: { p: SceneProps; i: number }) {
  const chair = p.config.layout?.seats[i].kind === "chair";
  const [x, y] = p.input.seats[i].position,
    active = p.selected === i;
  const mark = badge(p, i),
    [l, w] = p.g.size;
  const sx = Math.min(1, (l - 1.75) / p.config.rows / 1.25),
    sy = Math.min(1, w / p.config.cols / 1.1);
  const [hover, setHover] = useState(false);
  return (
    <group
      position={[x, 0, y]}
      rotation={[0, (-(p.input.seats[i].angle ?? 0) * Math.PI) / 180, 0]}
      scale={[sx, 1, sy]}
      onClick={(e) => {
        e.stopPropagation();
        p.select(i);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHover(true);
      }}
      onPointerOut={() => setHover(false)}
    >
      {(active || hover || p.layer === "Seat map") && (
        <Box
          at={[0, 0.025, 0]}
          size={chair ? [0.48, 0.03, 0.48] : [1.1, 0.03, 1]}
          color={p.layer === "Seat map" && p.scores.length ? heat(p.scores[i]) : "#ffcf1b"}
          opacity={0.85}
        />
      )}
      {chair ? (
        <group>
          <Box at={[0, 0.45, 0]} size={[0.42, 0.065, 0.48]} color="#2b54ff" />
          <Box at={[0.2, 0.66, 0]} size={[0.06, 0.43, 0.48]} color="#1c43dd" />
          {[-0.18, 0.18].map((s) => (
            <Box key={s} at={[0, 0.22, s]} size={[0.06, 0.44, 0.05]} color={steel} />
          ))}
        </group>
      ) : (
        <>
          <Box
            at={[-0.19, 0.73, 0]}
            size={[0.59, 0.075, 0.86]}
            color={active || hover ? "#ffdf26" : wood}
          />
          <Box at={[-0.37, 0.54, 0]} size={[0.05, 0.25, 0.73]} color="#bd895b" />
          {[-1, 1].map((s) => (
            <group key={s}>
              <Box at={[-0.2, 0.36, s * 0.36]} size={[0.055, 0.72, 0.045]} color={steel} />
              <Box at={[-0.2, 0.05, s * 0.36]} size={[0.49, 0.05, 0.055]} color={steel} />
              {mark !== "♿" && (
                <>
                  <Box at={[0.31, 0.23, s * 0.19]} size={[0.05, 0.44, 0.04]} color={steel} />
                  <Box at={[0.31, 0.045, s * 0.19]} size={[0.4, 0.045, 0.04]} color={steel} />
                </>
              )}
            </group>
          ))}
          {mark !== "♿" && (
            <>
              <Box at={[0.31, 0.45, 0]} size={[0.42, 0.065, 0.48]} color="#2b54ff" />
              <Box at={[0.51, 0.69, 0]} size={[0.065, 0.43, 0.48]} color="#1c43dd" />
            </>
          )}
          {i % 3 === 1 && (
            <group rotation={[0, 0.16, 0]}>
              <Box
                at={[-0.18, 0.785, 0.12]}
                size={[0.22, 0.028, 0.3]}
                color={i % 2 ? "#fefefe" : "#6388ad"}
              />
            </group>
          )}
        </>
      )}
      {mark && <Marker text={mark} />}
    </group>
  );
}

function CustomShell({
  points,
  height,
  wall,
  floor,
}: {
  points: Point[];
  height: number;
  wall: string;
  floor: string;
}) {
  const shape = useMemo(() => new Shape(points.map(([x, y]) => new Vector2(x, -y))), [points]);
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.18, 0]} receiveShadow>
        <extrudeGeometry args={[shape, { depth: 0.18, bevelEnabled: false }]} />
        <meshStandardMaterial color={floor} />
      </mesh>
      {points.map(([x, y], i) => {
        const [a, b] = points[(i + 1) % points.length];
        const length = Math.hypot(a - x, b - y);
        return (
          <group
            key={i}
            position={[(a + x) / 2, 0, (b + y) / 2]}
            rotation={[0, -Math.atan2(b - y, a - x), 0]}
          >
            <Box at={[0, 0.07, 0]} size={[length, 0.14, 0.09]} color={trim} />
            <Box
              at={[0, height / 2, 0]}
              size={[length, height, 0.06]}
              color={wall}
              opacity={0.29}
            />
            <Box at={[0, height, 0]} size={[length, 0.035, 0.065]} color={trim} opacity={0.65} />
          </group>
        );
      })}
    </>
  );
}
function Model(p: SceneProps) {
  const layout = p.config.layout;
  const [x, y, z] = p.g.size;
  const { camera, size, invalidate } = useThree();
  const [sides, setSides] = useState([true, true]);
  useFrame(() => {
    const a = camera.position.x > 0,
      b = camera.position.z > 0;
    if (a !== sides[0] || b !== sides[1]) setSides([a, b]);
  });
  useLayoutEffect(() => {
    camera.zoom =
      p.zoom *
      Math.min(
        size.width / (Math.hypot(x, y) * 1.07),
        size.height / ((x * 0.55 + y * 0.83) * 0.56 + z * 0.84) / 1.08,
      );
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, size, p.zoom, x, y, z, invalidate]);
  const floor =
    p.config.floor === "hardwood" ? "#deb586" : p.config.floor === "carpet" ? "#9dabbc" : "#f1f0e8";
  const visible = (face: Face) =>
    face === "front"
      ? sides[0]
      : face === "back"
        ? !sides[0]
        : face === "left"
          ? sides[1]
          : face === "right"
            ? !sides[1]
            : true;
  const wall = p.config.wall === "brick" ? "#e6c2ac" : "#f1f4ff";
  return (
    <>
      <hemisphereLight intensity={1.65} color="#ffffff" groundColor="#e9efff" />
      <directionalLight
        position={[4, 11, 6]}
        intensity={2.1}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-11}
        shadow-camera-right={11}
        shadow-camera-top={11}
        shadow-camera-bottom={-11}
        shadow-bias={-0.00025}
        shadow-normalBias={0.014}
      />
      <group position={[-x / 2, -z * 0.4, -y / 2]}>
        {layout && !isBox(layout, p.g.size) ? (
          <CustomShell points={layout.outline} height={z} wall={wall} floor={floor} />
        ) : (
          <>
            <Box at={[x / 2, -0.16, y / 2]} size={[x + 0.22, 0.22, y + 0.22]} color="#263656" />
            <Box at={[x / 2, -0.055, y / 2]} size={[x + 0.17, 0.12, y + 0.17]} color={floor} />
            {Array.from({ length: Math.floor(x) }, (_, i) => (
              <Box key={i} at={[i + 1, 0.007, y / 2]} size={[0.009, 0.003, y]} color="#c4cdd2" />
            ))}
            {Array.from({ length: Math.floor(y) }, (_, i) => (
              <Box key={i} at={[x / 2, 0.007, i + 1]} size={[x, 0.003, 0.009]} color="#c4cdd2" />
            ))}
            {p.g.zones.map((zone) => {
              const f = zone.face,
                tint = overlay(p, zone);
              if (f === "floor" || !visible(f)) return null;
              return zone.parts.map(([a, b, c, d], k) => {
                const u = (a + c) / 2,
                  v = (b + d) / 2,
                  w = c - a,
                  h = d - b;
                if (f === "ceiling")
                  return tint ? (
                    <Box
                      key={zone.id}
                      at={[u, z + 0.08, v]}
                      size={[w - 0.04, 0.065, h - 0.04]}
                      color={tint}
                      opacity={0.42}
                    />
                  ) : null;
                const front = f === "front" || f === "back";
                const pos: XYZ = front
                  ? [f === "front" ? -0.06 : x + 0.06, v, u]
                  : [u, v, f === "left" ? -0.06 : y + 0.06];
                const angle =
                  f === "front"
                    ? Math.PI / 2
                    : f === "back"
                      ? -Math.PI / 2
                      : f === "left"
                        ? 0
                        : Math.PI;
                const board = zone.kind === "board",
                  window = zone.kind === "window",
                  door = zone.kind === "door";
                return (
                  <group key={zone.id + "-" + k} position={pos} rotation={[0, angle, 0]}>
                    <Box
                      at={[0, 0, 0]}
                      size={[w, h, 0.12]}
                      color={tint ?? (window ? "#73c7ff" : door ? "#be905f" : board ? steel : wall)}
                    />
                    {tint && (
                      <Box at={[0, 0, 0.07]} size={[w * 0.98, h * 0.98, 0.035]} color={tint} />
                    )}
                    {board && (
                      <>
                        <Box
                          at={[0, 0, 0.085]}
                          size={[w - 0.13, h - 0.12, 0.055]}
                          color={p.config.board === "white" ? white : "#192847"}
                        />
                        <Box at={[0, -h / 2, 0.13]} size={[w, 0.045, 0.18]} color={trim} />
                        {[0.48, 0.33, 0.43].map((n, i) => (
                          <Box
                            key={n}
                            at={[-w * 0.19, h * 0.24 - i * 0.13, 0.117]}
                            size={[n * w * 0.56, 0.015, 0.01]}
                            color="#b5d3c9"
                          />
                        ))}
                      </>
                    )}
                    {door && (
                      <>
                        <Box at={[0, 0.4, 0.069]} size={[0.52, 0.68, 0.025]} color="#a2c8dc" />
                        <Box at={[0.33, -0.08, 0.1]} size={[0.18, 0.05, 0.1]} color={steel} />
                      </>
                    )}
                    {window && (
                      <>
                        {[-1, 1].map((s) => (
                          <Box
                            key={s}
                            at={[0, (s * h) / 2, 0.095]}
                            size={[w + 0.1, 0.085, 0.22]}
                            color={white}
                          />
                        ))}
                        <Box at={[0, h * 0.18, 0.084]} size={[w, 0.06, 0.09]} color={white} />
                        {Array.from({ length: 7 }, (_, j) => (
                          <Box
                            key={j}
                            at={[w * (j / 6 - 0.5), 0, 0.085]}
                            size={[j % 2 ? 0.044 : 0.09, h, 0.11]}
                            color={white}
                          />
                        ))}
                      </>
                    )}
                  </group>
                );
              });
            })}
            {(["front", "left", "right", "back"] as const).map((f) => {
              const horiz = f === "left" || f === "right";
              return (
                <group
                  key={f}
                  position={[
                    horiz ? x / 2 : f === "front" ? -0.06 : x + 0.06,
                    0,
                    horiz ? (f === "left" ? -0.06 : y + 0.06) : y / 2,
                  ]}
                  rotation={[0, horiz ? 0 : Math.PI / 2, 0]}
                >
                  <Box at={[0, 0.07, 0]} size={[horiz ? x : y, 0.14, 0.16]} color={trim} />
                  {visible(f) && (
                    <Box
                      at={[0, z, 0]}
                      size={[horiz ? x + 0.17 : y + 0.17, 0.065, 0.18]}
                      color={trim}
                    />
                  )}
                </group>
              );
            })}
          </>
        )}
        <group
          position={[p.input.teacher[0], 0, p.input.teacher[1]]}
          rotation={[0, (-(layout?.teacher.angle ?? 0) * Math.PI) / 180, 0]}
        >
          {layout?.teacher.kind === "table" ? (
            <>
              <Box at={[0, 0.76, 0]} size={[0.75, 0.07, 1.3]} color={wood} />
              {[-0.3, 0.3].flatMap((a) =>
                [-0.56, 0.56].map((b) => (
                  <Box
                    key={a + "-" + b}
                    at={[a, 0.37, b]}
                    size={[0.06, 0.74, 0.06]}
                    color={steel}
                  />
                )),
              )}
              <Box at={[0.08, 0.81, 0.3]} size={[0.26, 0.025, 0.33]} color={white} />
            </>
          ) : layout?.teacher.kind === "standing" ? (
            <>
              <Box at={[0, 0.03, 0]} size={[0.38, 0.05, 0.38]} color="#c88439" />
              <Marker text="T" />
            </>
          ) : (
            <>
              <Box at={[0, 0.51, 0]} size={[0.53, 1, 0.86]} color="#bf8756" />
              <Box at={[0, 1.04, 0]} size={[0.72, 0.1, 1.03]} color={wood} />
              <Box at={[0, 1.12, 0]} size={[0.29, 0.04, 0.45]} color={steel} />
              <Box at={[0.14, 1.29, 0]} size={[0.04, 0.34, 0.45]} color={steel} />
            </>
          )}
        </group>
        {p.input.seats.map((_, i) => (
          <Desk key={i} i={i} p={p} />
        ))}
        {p.input.scenario.sources?.map(({ kind, position: [a, b, c] }) => {
          return (
            <group key={kind} position={[a, c, b]}>
              {kind === "hvac" && (
                <>
                  <Box at={[0, 0, 0]} size={[0.23, 0.39, 1]} color={white} />
                  <Box at={[0.119, -0.09, 0]} size={[0.025, 0.08, 0.85]} color={steel} />
                </>
              )}
              <Marker noise text={kind === "hvac" ? "✣" : kind === "door" ? "D" : "≋"} />
            </group>
          );
        })}
      </group>
      <OrbitControls
        makeDefault
        enablePan={false}
        enableDamping={false}
        minPolarAngle={0.12}
        maxPolarAngle={1.47}
        minZoom={10}
        maxZoom={240}
      />
    </>
  );
}
export default function Room3D(p: SceneProps) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) {
      p.fallback();
      return;
    }
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    setReady(true);
  }, []);
  return ready ? (
    <Canvas
      key={p.reset}
      orthographic
      shadows="percentage"
      frameloop="demand"
      dpr={[1, 2]}
      camera={{ position: [11, 12, 16], near: 0.1, far: 100 }}
    >
      <Model {...p} />
    </Canvas>
  ) : null;
}

