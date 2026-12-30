/** @type {import('next').NextConfig} */
const config = {
  // Native/ONNX packages must be loaded by Node, not bundled.
  serverExternalPackages: ["@huggingface/transformers", "pg"],
};

export default config;
