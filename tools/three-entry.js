// vendor/three.js の元。ゲームで使うものだけを window.THREE に出す。足りないものはここに足して作り直す:
//   作業用の別フォルダで npm i three@0.188.0 esbuild@0.28.2 を実行し、このファイルをそこへコピーして
//   npx esbuild three-entry.js --bundle --minify --format=iife --global-name=THREE --target=es2020 --legal-comments=inline --outfile=three.js
//   できた three.js を vendor/ に置く
export {
  WebGLRenderer, Scene, Camera, Matrix4, Vector3, Color, Quaternion, Euler,
  InstancedMesh, Mesh, PlaneGeometry, BufferGeometry, BufferAttribute,
  MeshLambertMaterial, MeshBasicMaterial, ShaderMaterial, DynamicDrawUsage, DoubleSide, FrontSide, BackSide, NormalBlending, AdditiveBlending,
  DirectionalLight, HemisphereLight, PCFShadowMap, SRGBColorSpace, NoToneMapping,
} from 'three';
export { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
