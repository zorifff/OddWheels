import { ACESFilmicToneMapping, Box3, DirectionalLight, HemisphereLight, Mesh, PerspectiveCamera, Scene, Sphere, Vector3, PMREMGenerator, WebGLRenderer } from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SKINS, type Skin } from '../vehicle/skins';

const WIDTH = 192;
const HEIGHT = 144;
const VIEW_DIRECTION = new Vector3(0.62, 0.3, 0.8).normalize();

let pictures: Map<Skin, string> | undefined;

/** Memotret setiap kendaraan dari model 3D aslinya, jadi gambarnya tidak pernah ketinggalan zaman. */
function takePictures(): Map<Skin, string> {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true });
  renderer.setSize(WIDTH, HEIGHT, false);
  renderer.toneMapping = ACESFilmicToneMapping;
  const camera = new PerspectiveCamera(26, WIDTH / HEIGHT, 0.1, 100);
  const sun = new DirectionalLight(0xffffff, 2.6);
  sun.position.set(4, 7, 6);
  const scene = new Scene().add(new HemisphereLight(0xffffff, 0x8d94a3, 1.6), sun);
  // Pantulan ruangan, supaya krom dan cat mengilap tidak tampak hitam.
  const reflections = new PMREMGenerator(renderer);
  scene.environment = reflections.fromScene(new RoomEnvironment()).texture;
  scene.environmentIntensity = 0.5;
  const bounds = new Sphere();

  const result = new Map<Skin, string>();
  for (const skin of SKINS) {
    const model = skin.create();
    // Beberapa langkah animasi supaya kaki dan badannya tidak kaku.
    for (let i = 0; i < 40; i++) model.animate({ speed: 14, steer: 0 }, 1 / 60);
    new Box3().setFromObject(model.root, true).getBoundingSphere(bounds);
    camera.position.copy(bounds.center).addScaledVector(VIEW_DIRECTION, bounds.radius * 4);
    camera.lookAt(bounds.center);
    scene.add(model.root);
    renderer.render(scene, camera);
    result.set(skin, renderer.domElement.toDataURL());
    scene.remove(model.root);
    // Materialnya dipakai bersama dengan kendaraan di balapan, jadi cukup bentuknya yang dilepas.
    model.root.traverse((child) => child instanceof Mesh && child.geometry.dispose());
  }
  reflections.dispose();
  renderer.dispose();
  renderer.forceContextLoss();
  return result;
}

/** Foto diambil sekali, saat pertama kali dibutuhkan. */
export function thumbnail(skin: Skin): HTMLImageElement {
  pictures ??= takePictures();
  const image = new Image(WIDTH, HEIGHT);
  image.src = pictures.get(skin)!;
  image.alt = '';
  image.draggable = false;
  return image;
}
