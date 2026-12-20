import { Canvas, useLoader, useThree } from "@react-three/fiber";
import { OrbitControls, useGLTF } from "@react-three/drei";
import {
  BufferGeometry,
  Float32BufferAttribute,
  TextureLoader,
  SRGBColorSpace,
  Mesh,
  DoubleSide,
} from "three";
import {
  Suspense,
  useEffect,
  useMemo,
  useState,
  Component,
  ReactNode,
} from "react";
import { Angle, root } from "./api";
type Head = {
  m: number;
  n: number;
  positions: number[];
  texture: string;
  scale: [number, number, number];
};
type Props = { url: string; hair: string; angle: Angle; reset: number };
class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <p>3D could not load. Try photo mode.</p>
    ) : (
      this.props.children
    );
  }
}
function Cut({ hair, scale }: { hair: string; scale: Head["scale"] }) {
  const path =
    window.innerWidth < 800 ? hair.replace(".glb", "-lite.glb") : hair;
  const { scene } = useGLTF(path);
  const mesh = scene.children[0] as Mesh;
  return (
    <mesh geometry={mesh.geometry} scale={scale}>
      <meshStandardMaterial
        color="#fff"
        roughness={0.86}
        vertexColors
        transparent
        side={DoubleSide}
      />
    </mesh>
  );
}
function Controls({ angle, reset }: Pick<Props, "angle" | "reset">) {
  const { camera, invalidate } = useThree();
  useEffect(() => {
    const theta = {
      front: 0,
      back: Math.PI,
      left: -Math.PI / 2,
      right: Math.PI / 2,
    }[angle];
    camera.position.set(Math.sin(theta) * 10.6, 0.25, Math.cos(theta) * 10.6);
    camera.lookAt(0, 0, 0);
    invalidate();
  }, [angle, reset, camera, invalidate]);
  return (
    <OrbitControls
      enableDamping={false}
      enablePan={false}
      minDistance={5.5}
      maxDistance={16}
      minPolarAngle={0.24}
      maxPolarAngle={2.3}
      makeDefault
    />
  );
}
function Model({ head, hair }: { head: Head; hair: string }) {
  const geometry = useMemo(() => {
    const geo = new BufferGeometry(),
      uv = [],
      idx = [];
    for (let j = 0; j < head.m; j++)
      for (let i = 0; i < head.n; i++) {
        uv.push(i / (head.n - 1), 1 - j / (head.m - 1));
        const k = j * head.n + i;
        if (i && j)
          idx.push(k - head.n - 1, k - 1, k, k - head.n - 1, k, k - head.n);
      }
    geo.setAttribute("position", new Float32BufferAttribute(head.positions, 3));
    geo.setAttribute("uv", new Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }, [head]);
  const url = "data:image/jpeg;base64," + head.texture;
  const texture = useLoader(TextureLoader, url);
  texture.colorSpace = SRGBColorSpace;
  useEffect(
    () => () => {
      texture.dispose();
      geometry.dispose();
      useLoader.clear(TextureLoader, url);
    },
    [texture, url, geometry],
  );
  return (
    <>
      <mesh geometry={geometry}>
        <meshBasicMaterial map={texture} side={DoubleSide} />
      </mesh>
      <Suspense fallback={null}>
        <Cut hair={hair} scale={head.scale} />
      </Suspense>
    </>
  );
}
export default function Viewer({ url, hair, angle, reset }: Props) {
  const [head, set] = useState<Head>(),
    [error, fail] = useState(false),
    [hidden, pause] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const changed = () => pause(document.hidden);
    document.addEventListener("visibilitychange", changed);
    fetch(root + url, { signal: controller.signal, cache: "no-store" })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(set)
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    return () => {
      controller.abort();
      document.removeEventListener("visibilitychange", changed);
    };
  }, [url.split("?")[0]]);
  if (error) return <p>Head unavailable. Use photo mode.</p>;
  if (!head) return <p>Loading head…</p>;
  return (
    <Boundary>
      <Canvas
        frameloop={hidden ? "never" : "demand"}
        camera={{ position: [0, 0.25, 10.6], fov: 20 }}
        dpr={[1, 1.5]}
        fallback={<p>WebGL unavailable. Use photo mode.</p>}
      >
        <ambientLight intensity={1.5} />
        <directionalLight position={[4, 7, 4]} intensity={2.4} />
        <directionalLight position={[-2, 2, -5]} intensity={3} />
        <Suspense fallback={null}>
          <group
            position-y={/full-afro|loc-bun/.test(hair) ? -0.35 : -0.12}
            scale={/full-afro|loc-bun/.test(hair) ? 0.92 : 1}
          >
            <Model head={head} hair={hair} />
          </group>
        </Suspense>
        <Controls angle={angle} reset={reset} />
      </Canvas>
    </Boundary>
  );
}
