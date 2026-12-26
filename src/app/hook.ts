import type * as THREE from 'three'

type Shader = Parameters<THREE.Material['onBeforeCompile']>[0]

/** Adds a change to the shader of a material on top of those it already has. `id` tells programs with different changes apart. */
export function hook(m: THREE.Material, id: string, change: (s: Shader) => void): void {
  const own = m.onBeforeCompile, before = m.customProgramCacheKey()
  m.onBeforeCompile = (s, r) => { own.call(m, s, r); change(s) }
  m.customProgramCacheKey = () => `${before} + ${id}`
  m.needsUpdate = true
}

/** Puts code after the first occurrence of an include. */
export const after = (code: string, include: string, more: string): string => code.replace(`#include <${include}>`, `#include <${include}>\n${more}`)
export const before = (code: string, include: string, more: string): string => code.replace(`#include <${include}>`, `${more}\n#include <${include}>`)
