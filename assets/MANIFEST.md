# Asset and model register

| Files | Origin and terms | Status |
| --- | --- | --- |
| apps/kiosk/public/lookbook/*.webp | Six original synthetic portraits created with OpenAI image generation for three interactive comparisons. | Illustrative campaign examples only. Separate from the style references used for customer edits. Review appearance, rights and haircut accuracy before a public launch. |
| apps/kiosk/public/cover.webp and assets/styles/set.png, braids.png and twists.png | Original synthetic campaign portrait and contact sheet generated for this project with OpenAI image generation | Sample use only. Review output rights, likeness and cut accuracy before commercial use. No real customer scans. |
| apps/kiosk/public/styles/*.webp | Sharp extracts 48 cells in three contact sheets via apps/kiosk/scripts.cjs | Row 1 of set.png is the synthetic original. All other rows are examples and reference inputs. Never use these complete images as customer results. |
| apps/kiosk/public/styles/*.glb | Original Blender procedural geometry with vertex colour fades. scripts/hair.py and scripts/collection.py build two mesh densities per active style | Archived for future 3D work. Excluded from the web export. Check fit, clipping and material quality before a pilot. No downloaded third party hair mesh. |
| assets/styles/catalogue.json | Generated with scripts/catalogue.py | Eleven pilot examples and twelve disabled records. Lengths are indicative. No style has passed human validation. |
| assets/face.obj | [Google MediaPipe canonical topology](https://github.com/google-ai-edge/mediapipe/blob/master/mediapipe/modules/face_geometry/data/canonical_face_model.obj) | Triangle connectivity only. Repository license included in mediapipe-LICENSE. |
| apps/kiosk/public/models/face.task | [Google Face Landmarker float16 v1](https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task) | Pose and mesh estimation. Confirm model terms separately from the runtime license. |
| apps/kiosk/public/models/segment.tflite | [Google Selfie Multiclass float32 v1](https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/1/selfie_multiclass_256x256.tflite) | [Segmentation model guide](https://ai.google.dev/edge/mediapipe/solutions/vision/image_segmenter). Confirm redistribution and commercial terms before use. |
| Browser WASM | Installed from @mediapipe/tasks-vision in package-lock.json | Copied during build. Retain Apache notices. |
| DM Sans and Cormorant Garamond | Fontsource distributions, SIL Open Font License | Font license texts included alongside this file. |
| GPT Image 2.6 Sunburst | [OpenAI image editing](https://developers.openai.com/api/reference/resources/images/methods/edit) | Default hosted editor. API credentials and billing required. Review rights, consent and retention before customer use. No weights distributed. |
| FLUX.2 pro | [BFL hosted multi-reference editing](https://docs.bfl.ai/flux_2/flux2_image_editing) | No weights included. Requires a paid account, contractual review, privacy review and validation before use. |

The application includes no FLAME, DECA, BiSeNet, research checkpoint, identity embedding or face recognition model. The local mesh solver uses its own geometry and measured landmarks. Neither source licenses nor synthetic sample status constitute clearance for a commercial deployment.

