# three.js, trimmed

`three.js` here is three.js r188 with everything the town doesn't use left out (560 KB instead of 2.2 MB, 141 KB over the wire). It is generated, so don't edit it. To rebuild it, save the export list below as `entry.js` next to an unpacked `three` package and run:

    npx esbuild entry.js --bundle --format=esm --minify --target=es2021 --legal-comments=inline --outfile=three.js

```js
export { WebGLRenderer, WebGLRenderTarget, Scene, Group, Object3D, Mesh, InstancedMesh, PerspectiveCamera, OrthographicCamera, BufferGeometry, BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, RawShaderMaterial, Points, DataArrayTexture, DataTexture, DepthTexture, CanvasTexture, Texture, Color, Vector2, Vector3, Vector4, Matrix4, Quaternion, Euler, CatmullRomCurve3, ShapeUtils, Frustum, LinearFilter, LinearMipmapLinearFilter, NearestFilter, RepeatWrapping, ClampToEdgeWrapping, RGBAFormat, RedFormat, DepthFormat, UnsignedByteType, UnsignedIntType, FloatType, HalfFloatType, SRGBColorSpace, NoColorSpace, LinearSRGBColorSpace, GLSL3, FrontSide, BackSide, DoubleSide, NoBlending, NormalBlending, AdditiveBlending, CustomBlending, AddEquation, OneFactor, LessEqualCompare, DynamicDrawUsage, MathUtils } from 'three';
```
