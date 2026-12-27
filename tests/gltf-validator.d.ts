declare module 'gltf-validator' {
  interface Report { issues: { numErrors: number; numWarnings: number; messages: { code: string; message: string; severity: number; pointer?: string }[] }; info: { totalTriangleCount: number; drawCallCount: number } }
  const validator: { validateBytes(data: Uint8Array, options?: { maxIssues?: number }): Promise<Report> }
  export default validator
}
