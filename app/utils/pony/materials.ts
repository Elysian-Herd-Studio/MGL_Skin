import {
  AlwaysStencilFunc, DataTexture, DoubleSide, EqualStencilFunc, KeepStencilOp,
  NearestFilter, NoColorSpace, ReplaceStencilOp, ShaderMaterial
} from 'three'
import { decodeCutieMark, type ManePart, type PonyConfig } from '../../../shared/utils/pony'
import { loadDyeMask } from './assets'
import { automaticHighlight, automaticShadow, colorRamp, recolor, recolorEye, remapIris, rgb, tint } from './palette'
import type { Cube, DyeMask, PonyAssets, StyleDefinition } from './types'

const eyeBones = new Set(['CommonFace', 'Style02CommonFace', 'Style03CommonFace', 'Smeile', 'Style03Smile', 'Angry', 'close', 'ScrunchedEyes', 'shut'])
const pupilBone = /^[lr]eye[23]?$/
const partNames = { frontMane: 'FRONT', backMane: 'BACK', tail: 'TAIL' } as const
const stylePartNames = { frontMane: 'front', backMane: 'back', tail: 'tail' } as const
const styleSuffixes = { frontMane: 'FrontMane', backMane: 'BackMane', tail: 'Tail' } as const
const bodyColors: Record<string, keyof PonyConfig> = {
  Body: 'bodyColor', Neck: 'neckColor', Head: 'headColor', Nose: 'noseColor',
  LeftEar: 'leftEarColor', RightEar: 'rightEarColor', Horn: 'hornColor'
}

const vertexShader = `
varying vec2 atlasUv;
varying vec3 lightNormal;
void main() {
  atlasUv = uv;
  lightNormal = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`

const fragmentShader = `
uniform sampler2D atlas;
varying vec2 atlasUv;
varying vec3 lightNormal;
void main() {
  vec4 color = texture2D(atlas, atlasUv);
  if (color.a < 0.1) discard;
  vec3 n = normalize(lightNormal) * (gl_FrontFacing ? 1.0 : -1.0);
  float key = max(0.0, dot(n, normalize(vec3(-0.5, 0.5, 0.7071068))));
  float fill = max(0.0, dot(n, normalize(vec3(0.35, 0.2, 0.9151503))));
  gl_FragColor = vec4(color.rgb * min(1.0, 0.4 + (key + fill) * 0.6), color.a);
}`

function textureFrom(source: ImageData, map?: (color: number, x: number, y: number) => number) {
  const pixels = new Uint8Array(source.data)
  if (map) {
    for (let offset = 0; offset < pixels.length; offset += 4) {
      if (!pixels[offset + 3]) continue
      const index = offset / 4
      const original = pixels[offset]! << 16 | pixels[offset + 1]! << 8 | pixels[offset + 2]!
      const color = map(original, index % source.width, Math.floor(index / source.width))
      pixels[offset] = color >> 16 & 255
      pixels[offset + 1] = color >> 8 & 255
      pixels[offset + 2] = color & 255
    }
  }
  const texture = new DataTexture(pixels, source.width, source.height)
  texture.flipY = false
  texture.magFilter = NearestFilter
  texture.minFilter = NearestFilter
  texture.generateMipmaps = false
  texture.colorSpace = NoColorSpace
  texture.needsUpdate = true
  return texture
}

function textureFromSurfacePalette(source: ImageData, colors: number[], ramps: Uint32Array[], legacy: boolean) {
  const columns = colors.length
  const width = source.width * columns
  const pixels = new Uint8Array(source.data.length * columns)
  for (let y = 0; y < source.height; y++) {
    for (let x = 0; x < source.width; x++) {
      const sourceOffset = (y * source.width + x) * 4
      const alpha = source.data[sourceOffset + 3]!
      if (!alpha) continue
      const original = source.data[sourceOffset]! << 16 | source.data[sourceOffset + 1]! << 8 | source.data[sourceOffset + 2]!
      for (let slot = 0; slot < columns; slot++) {
        const color = legacy ? tint(original, colors[slot]!) : recolor(original, ramps[slot]!)
        const targetOffset = (y * width + slot * source.width + x) * 4
        pixels[targetOffset] = color >> 16 & 255
        pixels[targetOffset + 1] = color >> 8 & 255
        pixels[targetOffset + 2] = color & 255
        pixels[targetOffset + 3] = alpha
      }
    }
  }
  const texture = new DataTexture(pixels, width, source.height)
  texture.flipY = false
  texture.magFilter = NearestFilter
  texture.minFilter = NearestFilter
  texture.generateMipmaps = false
  texture.colorSpace = NoColorSpace
  texture.needsUpdate = true
  return texture
}

function channelsFor(mask: DyeMask, part: ManePart) {
  const channels = new Uint8Array(mask.texture_width * mask.texture_height)
  for (const region of mask.regions) {
    if (region.part !== partNames[part]) continue
    const channel = mask.version < 3 ? region.channel === 1 ? 4 : 5 : region.channel
    for (const [y, start, end] of region.runs) {
      channels.fill(channel, y * mask.texture_width + start, y * mask.texture_width + end)
    }
  }
  return channels
}

function slotForChannel(definition: StyleDefinition | undefined, part: ManePart, channel: number) {
  if (channel <= 0) return 0
  const slots = definition?.parts[stylePartNames[part]]?.slots
  return slots?.[channel - 1] ?? channel
}

function isPupil(cube: Cube) {
  if (!Array.isArray(cube.uv)) return false
  const [u, v] = cube.uv
  const width = (Math.floor(cube.size[0]) + Math.floor(cube.size[2])) * 2
  const height = Math.floor(cube.size[1]) + Math.floor(cube.size[2])
  return u >= 7.99 && u + width <= 16.01 && v >= 4.99 && v + height <= 10.01 && width > 5
}

function isSclera(cube: Cube) {
  if (Array.isArray(cube.uv)) return false
  const face = cube.uv.north
  if (!face) return false
  const [u, v] = face.uv
  const [w, h] = face.uv_size
  return Math.min(u, u + w) >= 0 && Math.max(u, u + w) <= 0.5
    && Math.min(v, v + h) >= 62 && Math.max(v, v + h) <= 63
}

function styleIdForBone(name: string, part: ManePart) {
  const match = /^Style(\d{2})(FrontMane|BackMane|Tail)/.exec(name)
  if (!match || match[2] !== styleSuffixes[part]) return undefined
  return match[1]
}

function bodyPatternZone(pattern: string, x: number, y: number) {
  const dot = (dx: number, dy: number, radius: number) => dx * dx + dy * dy <= radius
  if (pattern === 'spots') {
    if (dot(x - 5, y - 4, 5) || dot(x - 16, y - 8, 8) || dot(x - 24, y - 3, 3)) return 0
    if (dot(x - 8, y - 10, 2) || dot(x - 13, y - 3, 1) || dot(x - 21, y - 5, 1) || dot(x - 23, y - 10, 3)) return 1
  } else if (pattern === 'stripes') {
    const line = (x + 2 - Math.floor(y / 3)) % 9
    if (y < 11 && line >= 2 && line <= 4 - Math.floor(y / 5)) return 0
    if (y < 7 && line >= 6 && line <= 7 - Math.floor(y / 4)) return 1
  }
  return -1
}

function legPatternZone(pattern: string, x: number, width: number, fromGround: number, height: number) {
  if (fromGround < 0 || fromGround >= height) return -1
  if (pattern === 'rings') return Math.floor((height - 1 - fromGround) * 7 / height)
  if (pattern === 'stripes') {
    const y = 13 - fromGround
    const bend = Math.min(x, width - 1 - x) >= width / 4 ? 1 : 0
    if (height === 14 && y < bend) return -1
    const value = ((y - bend) % 7 + 7) % 7
    return value === 2 || value === 3 ? 0 : value === 5 || value === 6 ? 1 : -1
  }
  if (pattern === 'spots') {
    const dot = (dx: number, dy: number, radius: number) => dx * dx + dy * dy <= radius
    if (dot(x - 2, fromGround - 10, 2) || dot(x - 5, fromGround - 3, 4)
      || dot(x - 5, fromGround - 16, 4) || dot(x - 2, fromGround - 23, 4)) return 0
    if (dot(x - 5, fromGround - 8, 1) || dot(x - 1, fromGround - 5, 1)
      || dot(x - 1, fromGround - 1, 1) || dot(x - 1, fromGround - 18, 1) || dot(x - 6, fromGround - 21, 2)) return 1
  }
  return -1
}

function legForBone(name: string) {
  if (name.startsWith('LForeLeg') || name.startsWith('LFront')) return 0
  if (name.startsWith('RForeLeg') || name.startsWith('RFront')) return 1
  if (name.startsWith('LHind')) return 2
  if (name.startsWith('RHind')) return 3
  return -1
}

function cubeUvOrigin(cube: Cube) {
  if (Array.isArray(cube.uv)) return cube.uv
  let minU = Infinity, minV = Infinity
  for (const face of Object.values(cube.uv)) {
    if (!face) continue
    const [u, v] = face.uv
    const [w, h] = face.uv_size
    minU = Math.min(minU, u, u + w)
    minV = Math.min(minV, v, v + h)
  }
  return [Number.isFinite(minU) ? minU : 0, Number.isFinite(minV) ? minV : 0] as [number, number]
}

function wingSegmentIndex(name: string, cubeIndex: number) {
  if (name === 'LOpendWing' || name === 'ROpendWing') return cubeIndex < 3 ? cubeIndex : -1
  if (name === 'LOpendWing01' || name === 'ROpendWing01') return cubeIndex < 4 ? cubeIndex + 3 : -1
  if (name === 'LClosedWing' || name === 'RClosedWing') return 0
  return -1
}

async function decodeBodyPaint(data: string) {
  if (!data || !/^1\.[\dA-Za-z+/]+$/.test(data) || typeof DecompressionStream === 'undefined') return null
  try {
    const encoded = atob(data.slice(2))
    const compressed = Uint8Array.from(encoded, character => character.charCodeAt(0))
    const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate'))
    const bytes = new Uint8Array(await new Response(stream).arrayBuffer())
    if (bytes.length === 0 || bytes.length % 7 !== 0) return null
    const pixels = new Uint32Array(256 * 256)
    let cursor = 0
    for (let offset = 0; offset < bytes.length;) {
      const start = bytes[offset]! * 256 + bytes[offset + 1]!
      const length = bytes[offset + 2]! * 256 + bytes[offset + 3]! + 1
      const color = 0xFF000000 | bytes[offset + 4]! << 16 | bytes[offset + 5]! << 8 | bytes[offset + 6]!
      if (start < cursor || start + length > pixels.length) return null
      pixels.fill(color, start, start + length)
      cursor = start + length
      offset += 7
    }
    return pixels
  } catch {
    return null
  }
}

export async function createPonyMaterials(config: PonyConfig, assets: PonyAssets, baseURL: string) {
  const masks = new Map<string, { mask: DyeMask, channels: Uint8Array }>()
  const dyeEnabled = config.maneDyeEnabled && !config.maneDyeHidden && config.maneDyePreset === 'stripe01'
  if (dyeEnabled) {
    await Promise.all((['frontMane', 'backMane', 'tail'] as const).map(async (part) => {
      const style = assets.styles[config[`${part}Style`]]
      const mask = style?.dye ?? await loadDyeMask(config[`${part}Style`], baseURL)
      masks.set(`${part}:${config[`${part}Style`]}`, { mask, channels: channelsFor(mask, part) })
    }))
  }

  const bodyPaint = await decodeBodyPaint(config.bodyPaint)
  const textures = new Map<string, DataTexture>()
  const materials = new Map<string, ShaderMaterial>()

  function material(key: string, makeTexture: () => DataTexture, role: 'body' | 'eye' | 'mask' | 'pupil' = 'body') {
    const id = `${key}:${role}`
    let result = materials.get(id)
    if (result) return result
    let texture = textures.get(key)
    if (!texture) {
      texture = makeTexture()
      textures.set(key, texture)
    }
    result = new ShaderMaterial({
      uniforms: { atlas: { value: texture } },
      vertexShader,
      fragmentShader,
      side: DoubleSide,
      stencilWrite: role === 'mask' || role === 'pupil',
      stencilRef: 1,
      stencilFunc: role === 'pupil' ? EqualStencilFunc : AlwaysStencilFunc,
      stencilWriteMask: 0xff,
      stencilFail: KeepStencilOp,
      stencilZFail: KeepStencilOp,
      stencilZPass: role === 'mask' ? ReplaceStencilOp : KeepStencilOp
    })
    result.userData.renderOrder = { body: 0, mask: 1, pupil: 2, eye: 3 }[role]
    materials.set(id, result)
    return result
  }

  function eyeMaterial(cube: Cube, role: 'eye' | 'mask' | 'pupil') {
    const black = isPupil(cube) ? config.pupilColor : config.eyelashColor
    return material(`eye:${black}`, () => {
      const iris = rgb(config.irisColor)
      const light = config.irisLightColorLocked ? remapIris(0x7BA1D2, 0x516BD1, iris) : rgb(config.irisLightColor)
      return textureFrom(assets.base, (color, x, y) => recolorEye(color,
        (x + 0.5) * 128 / assets.base.width, (y + 0.5) * 128 / assets.base.height,
        iris, light, rgb(black), rgb(config.scleraColor)))
    }, role)
  }

  function maneMaterial(part: ManePart, styleId: string) {
    const resolvedStyleId = assets.styles[styleId] ? styleId : '01'
    const style = assets.styles[resolvedStyleId]
    const source = style?.texture ?? assets.mane
    const definition = style?.definition
    const dye = masks.get(`${part}:${resolvedStyleId}`)
    const linked = part !== 'frontMane' && config[`${part}ColorLocked`]
    const palettePart = linked ? 'frontMane' : part
    const base = rgb(config[`${palettePart}Color`])
    const shadow = config[`${palettePart}ShadowColorLocked`] ? automaticShadow(base) : rgb(config[`${palettePart}ShadowColor`])
    const highlight = config[`${palettePart}HighlightColorLocked`] ? automaticHighlight(base) : rgb(config[`${palettePart}HighlightColor`])
    const baseRamp = colorRamp(base, shadow, highlight)
    const colors = [base, ...config[`${part}DyeColors`].map(color => color ? rgb(color) : base)]
    const ramps = colors.map(color => color === base ? baseRamp : colorRamp(color))
    return material(`mane:${part}:${resolvedStyleId}:${base}:${config.maneShadingMode}:${colors.join(',')}`, () => textureFrom(source, (color, x, y) => {
      const channel = dye ? dye.channels[
        Math.floor((y + 0.5) * dye.mask.texture_height / source.height) * dye.mask.texture_width
        + Math.floor((x + 0.5) * dye.mask.texture_width / source.width)
      ] ?? 0 : 0
      const slot = slotForChannel(definition, part, channel)
      const dyeColor = colors[slot] ?? base
      const ramp = ramps[slot] ?? baseRamp
      return config.maneShadingMode === 'legacy' ? tint(color, dyeColor) : recolor(color, ramp)
    }))
  }

  function surfaceManeMaterial(name: string) {
    if (!dyeEnabled) return null
    const match = /^Style(\d{2})(FrontMane|BackMane|Tail)/.exec(name)
    if (!match) return null
    const part: ManePart = match[2] === 'FrontMane' ? 'frontMane' : match[2] === 'BackMane' ? 'backMane' : 'tail'
    const style = assets.styles[match[1]!]
    const bone = style?.surfaces.bones[name]
    const source = style?.texture
    if (!style || !bone || !source || style.surfaces.version !== 1
      || style.surfaces.texture_width !== source.width || style.surfaces.texture_height !== source.height) return null

    const slots = style.definition.parts[stylePartNames[part]]?.slots
    const channelSlots = Array.from({ length: 6 }, (_, index) => (slots?.[index] ?? index + 1) - 1)
    if (channelSlots.some(slot => !Number.isInteger(slot) || slot < 0 || slot > 5)) return null

    const linked = part !== 'frontMane' && config[`${part}ColorLocked`]
    const palettePart = linked ? 'frontMane' : part
    const base = rgb(config[`${palettePart}Color`])
    const shadow = config[`${palettePart}ShadowColorLocked`] ? automaticShadow(base) : rgb(config[`${palettePart}ShadowColor`])
    const highlight = config[`${palettePart}HighlightColorLocked`] ? automaticHighlight(base) : rgb(config[`${palettePart}HighlightColor`])
    const baseRamp = colorRamp(base, shadow, highlight)
    const colors = config[`${part}DyeColors`].map(color => color ? rgb(color) : base)
    const ramps = colors.map(color => color === base ? baseRamp : colorRamp(color))
    const key = `mane-surface:${part}:${match[1]}:${base}:${config.maneShadingMode}:${shadow}:${highlight}:${colors.join(',')}`
    return {
      material: material(key, () => textureFromSurfacePalette(source, colors, ramps, config.maneShadingMode === 'legacy')),
      bone,
      channelSlots
    }
  }

  function bodyMaterial(name: string, cube: Cube, cubeIndex: number) {
    const field = bodyColors[name]
      ?? (/^L(?:Front|ForeLeg)/.test(name) ? 'leftFrontLimbColor'
        : /^R(?:Front|ForeLeg)/.test(name) ? 'rightFrontLimbColor'
          : name.startsWith('LHind') ? 'leftHindLimbColor'
            : name.startsWith('RHind') ? 'rightHindLimbColor'
              : /wing/i.test(name) ? 'wingColor' : undefined)
    if (!field) return material('base', () => textureFrom(assets.base))
    const segment = /wing/i.test(name) ? wingSegmentIndex(name, cubeIndex) : -1
    const segmentColor = segment >= 0 ? config.wingSegments[segment] : null
    const base = rgb(segmentColor ?? String(config[field]))
    const side = name === 'LHindLeg' ? 'left' : name === 'RHindLeg' ? 'right' : ''
    const mark = side ? decodeCutieMark(side === 'left' || config.cutieMarkLinked ? config.cutieMarkLeft : config.cutieMarkRight) : null
    const leg = legForBone(name)
    const key = [name, base, mark ? side : '', config.bodyShadingMode, config.coatPattern,
      config.coatPatternColors.join(','), config.limbPatterns.join(','), config.limbPatternLengths.join(','),
      config.limbPatternColors.join(','), bodyPaint ? 'paint' : ''].join(':')
    return material(`body:${key}`, () => {
      const main = base === rgb(config.bodyColor)
      const shadow = main && !config.bodyShadowColorLocked ? rgb(config.bodyShadowColor) : automaticShadow(base)
      const highlight = main && !config.bodyHighlightColorLocked ? rgb(config.bodyHighlightColor) : automaticHighlight(base)
      const ramp = colorRamp(base, shadow, highlight)
      const patternRamps = new Map<number, Uint32Array>()
      const patternRamp = (color: number) => {
        let value = patternRamps.get(color)
        if (!value) {
          value = colorRamp(color)
          patternRamps.set(color, value)
        }
        return value
      }
      const [originU, originV] = cubeUvOrigin(cube)
      return textureFrom(assets.base, (original, x, y) => {
        const logicalX = Math.floor((x + 0.5) * 128 / assets.base.width)
        const logicalY = Math.floor((y + 0.5) * 128 / assets.base.height)
        let color = config.bodyShadingMode === 'legacy' ? tint(original, base) : recolor(original, ramp)
        let override: string | null = null
        if (name === 'Body' && config.coatPattern !== 'plain') {
          const zone = bodyPatternZone(config.coatPattern, ((logicalX % 28) + 28) % 28, ((logicalY % 14) + 14) % 14)
          override = zone >= 0 ? config.coatPatternColors[zone] : null
        } else if (leg >= 0) {
          const pattern = config.limbPatterns[leg]
          const height = config.limbPatternLengths[leg] === 'long' ? leg < 2 ? 26 : 20 : 14
          const localX = ((logicalX - Math.floor(originU)) % 8 + 8) % 8
          const localY = ((logicalY - Math.floor(originV)) % height + height) % height
          const zone = legPatternZone(pattern, localX, 8, localY, height)
          const slot = zone >= 0 ? leg * 8 + zone + 1 : !name.endsWith('Leg') ? leg * 8 : -1
          override = slot >= 0 ? config.limbPatternColors[slot] : null
        }
        if (override) {
          const colorValue = rgb(override)
          color = config.bodyShadingMode === 'legacy' ? tint(original, colorValue) : recolor(original, patternRamp(colorValue))
        }
        let painted = false
        if (bodyPaint) {
          const paintX = Math.min(255, Math.floor(x * 256 / assets.base.width))
          const paintY = Math.min(255, Math.floor(y * 256 / assets.base.height))
          const ink = bodyPaint[paintY * 256 + paintX]
          if (ink) {
            const shade = (54 * (original >> 16 & 255) + 183 * (original >> 8 & 255) + 19 * (original & 255) + 128) >> 8
            color = tint(ink & 0xFFFFFF, shade * 0x010101)
            painted = true
          }
        }
        if (!mark || painted) return color
        const dx = Math.floor(x * 256 / assets.base.width) - (side === 'left' ? 88 : 56)
        const dy = Math.floor(y * 256 / assets.base.height) - (side === 'left' ? 54 : 78)
        if (dx < 0 || dx >= 12 || dy < 0 || dy >= 12) return color
        const index = (dy * 12 + 11 - dx) * 4
        if (mark[index + 3] !== 255) return color
        const shade = (54 * (original >> 16 & 255) + 183 * (original >> 8 & 255) + 19 * (original & 255) + 128) >> 8
        return tint(mark[index]! << 16 | mark[index + 1]! << 8 | mark[index + 2]!, shade * 0x010101)
      })
    })
  }

  return {
    surfaceManeMaterial,
    get(name: string, cube: Cube, cubeIndex = 0) {
      if (pupilBone.test(name)) return eyeMaterial(cube, 'pupil')
      if (eyeBones.has(name)) return eyeMaterial(cube, isSclera(cube) ? 'mask' : 'eye')
      if (/tail/i.test(name)) {
        const styleId = styleIdForBone(name, 'tail') ?? config.tailStyle
        return maneMaterial('tail', styleId)
      }
      if (/backmane/i.test(name)) {
        const styleId = styleIdForBone(name, 'backMane') ?? config.backManeStyle
        return maneMaterial('backMane', styleId)
      }
      if (/mane/i.test(name)) {
        const styleId = styleIdForBone(name, 'frontMane') ?? config.frontManeStyle
        return maneMaterial('frontMane', styleId)
      }
      return bodyMaterial(name, cube, cubeIndex)
    },
    dispose() {
      materials.forEach(item => item.dispose())
      textures.forEach(item => item.dispose())
      materials.clear()
      textures.clear()
    }
  }
}
