export type ManePart = 'frontMane' | 'backMane' | 'tail'

export const PONY_KINDS = ['陆马', '独角兽', '飞马', '天角兽'] as const

const maneStyles = ['01', '02', '03', '04', '05', '06', '07', '08', '09']
const eyeStyles = ['01', '02', '03']
const maneLegacy: Record<string, string> = { TS: '01', RD: '02', RR: '03', PP: '04', AJ: '05', FS: '06' }
const eyeLegacy: Record<string, string> = { TS: '01', RR: '02', FS: '03' }

const defaults = {
  name: 'default',
  frontManeStyle: '01',
  backManeStyle: '01',
  tailStyle: '01',
  frontManeMirrored: false,
  backManeMirrored: false,
  tailMirrored: false,
  eyeStyle: '01',
  irisColor: '#516BD1',
  irisLightColor: '#7BA1D2',
  irisLightColorLocked: true,
  eyelashColor: '#000000',
  scleraColor: '#FFFFFF',
  pupilColor: '#000000',
  hornColor: '#FFFFFF',
  wingColor: '#FFFFFF',
  wingSegments: [] as Array<string | null>,
  bodyColor: '#FFFFFF',
  bodyShadingMode: 'soft',
  bodyShadowColor: '#E3E3E3',
  bodyHighlightColor: '#FFFFFF',
  bodyShadowColorLocked: true,
  bodyHighlightColorLocked: true,
  neckColor: '#FFFFFF',
  headColor: '#FFFFFF',
  leftEarColor: '#FFFFFF',
  rightEarColor: '#FFFFFF',
  limbColor: '#FFFFFF',
  leftFrontLimbColor: '#FFFFFF',
  rightFrontLimbColor: '#FFFFFF',
  leftHindLimbColor: '#FFFFFF',
  rightHindLimbColor: '#FFFFFF',
  coatPattern: 'plain',
  coatPatternColors: [] as Array<string | null>,
  limbPatterns: ['plain', 'plain', 'plain', 'plain'],
  limbPatternLengths: [] as Array<string>,
  limbPatternColors: [] as Array<string | null>,
  hindLegsLinked: true,
  frontSidesLinked: true,
  hindSidesLinked: true,
  limbLinkVersion: 0,
  noseColor: '#FFFFFF',
  frontManeColor: '#FFFFFF',
  backManeColor: '#FFFFFF',
  tailColor: '#FFFFFF',
  maneShadingMode: 'soft',
  maneColorLinkVersion: 0,
  backManeColorLocked: true,
  tailColorLocked: true,
  frontManeShadowColor: '#E3E3E3',
  frontManeHighlightColor: '#FFFFFF',
  backManeShadowColor: '#E3E3E3',
  backManeHighlightColor: '#FFFFFF',
  tailShadowColor: '#E3E3E3',
  tailHighlightColor: '#FFFFFF',
  frontManeShadowColorLocked: true,
  frontManeHighlightColorLocked: true,
  backManeShadowColorLocked: true,
  backManeHighlightColorLocked: true,
  tailShadowColorLocked: true,
  tailHighlightColorLocked: true,
  maneDyeEnabled: false,
  maneDyeHidden: false,
  maneDyePreset: 'stripe01',
  maneDyeColor: '#E45AA5',
  maneDyeAccentColor: '#71318F',
  frontManeDyeColors: [] as Array<string | null>,
  backManeDyeColors: [] as Array<string | null>,
  tailDyeColors: [] as Array<string | null>,
  magicGlowColor: '#AA00FF',
  satchelColor: '#8B4E00',
  satchelColorLocked: true,
  bodyPaint: '',
  cutieMarkLeft: '',
  cutieMarkRight: '',
  cutieMarkLinked: true,
  showHorn: true,
  showWings: false,
  hornColorLocked: true,
  wingColorLocked: true,
  bodyColorLocked: true,
  noseColorLocked: true,
  neckColorLocked: true,
  headColorLocked: true,
  leftEarColorLocked: true,
  rightEarColorLocked: true,
  leftFrontLimbColorLocked: true,
  rightFrontLimbColorLocked: true,
  leftHindLimbColorLocked: true,
  rightHindLimbColorLocked: true
}

export type PonyConfig = typeof defaults

export function ponyColor(value: unknown, fallback = '#FFFFFF'): string {
  if (typeof value !== 'string' || !/^#?(?:[\da-f]{6}|[\da-f]{8})$/i.test(value)) return fallback
  return `#${value.slice(-6).toUpperCase()}`
}

export function decodeCutieMark(value: unknown): Uint8Array | null {
  if (typeof value !== 'string' || value.length !== 768 || !/^[\dA-Za-z+/]+$/.test(value)) return null
  try {
    const bytes = Uint8Array.from(atob(value), character => character.charCodeAt(0))
    if (bytes.length !== 576) return null
    for (let i = 3; i < bytes.length; i += 4) {
      if (bytes[i] !== 0 && bytes[i] !== 255) return null
    }
    return bytes
  } catch {
    return null
  }
}

function styleId(value: unknown, part: ManePart | 'eye') {
  if (typeof value !== 'string') return '01'
  const legacy = part === 'eye' ? eyeLegacy : maneLegacy
  const id = Object.hasOwn(legacy, value) ? legacy[value]! : value
  return (part === 'eye' ? eyeStyles : maneStyles).includes(id) ? id : '01'
}

function colorSlots(value: unknown, count: number) {
  return Array.from({ length: count }, (_, index) => {
    if (!Array.isArray(value)) return null
    const color = ponyColor(value[index], '')
    return color || null
  })
}

function stringSlots(value: unknown, count: number, valid: (value: unknown) => value is string) {
  return Array.from({ length: count }, (_, index) => {
    const item = Array.isArray(value) ? value[index] : undefined
    return valid(item) ? item : ''
  })
}

function sameRgb(a: string, b: string) {
  return a.slice(-6) === b.slice(-6)
}

function legUpper(config: PonyConfig, leg: number) {
  return [config.leftFrontLimbColor, config.rightFrontLimbColor, config.leftHindLimbColor, config.rightHindLimbColor][leg]!
}

function setLegUpper(config: PonyConfig, leg: number, color: string) {
  if (leg === 0) config.leftFrontLimbColor = color
  else if (leg === 1) config.rightFrontLimbColor = color
  else if (leg === 2) config.leftHindLimbColor = color
  else config.rightHindLimbColor = color
}

function legLocked(config: PonyConfig, leg: number) {
  return [config.leftFrontLimbColorLocked, config.rightFrontLimbColorLocked,
    config.leftHindLimbColorLocked, config.rightHindLimbColorLocked][leg]!
}

function setLegLocked(config: PonyConfig, leg: number, value: boolean) {
  if (leg === 0) config.leftFrontLimbColorLocked = value
  else if (leg === 1) config.rightFrontLimbColorLocked = value
  else if (leg === 2) config.leftHindLimbColorLocked = value
  else config.rightHindLimbColorLocked = value
}

function sameLeg(config: PonyConfig, a: number, b: number) {
  const aStart = a * 8
  const bStart = b * 8
  return sameRgb(legUpper(config, a), legUpper(config, b))
    && legLocked(config, a) === legLocked(config, b)
    && config.limbPatterns[a] === config.limbPatterns[b]
    && config.limbPatternLengths[a] === config.limbPatternLengths[b]
    && config.limbPatternColors.slice(aStart, aStart + 8).every((color, index) => color === config.limbPatternColors[bStart + index])
}

function copyLeg(config: PonyConfig, source: number, target: number) {
  setLegUpper(config, target, legUpper(config, source))
  setLegLocked(config, target, legLocked(config, source))
  config.limbPatterns[target] = config.limbPatterns[source]!
  config.limbPatternLengths[target] = config.limbPatternLengths[source]!
  config.limbPatternColors.copyWithin(target * 8, source * 8, source * 8 + 8)
}

function syncLegLinks(config: PonyConfig) {
  if (config.frontSidesLinked) copyLeg(config, 0, 1)
  if (config.hindLegsLinked) {
    config.hindSidesLinked = config.frontSidesLinked
    copyLeg(config, 0, 2)
    copyLeg(config, 1, 3)
  } else if (config.hindSidesLinked) {
    copyLeg(config, 2, 3)
  }
  config.limbLinkVersion = 1
}

function sanitizeBodyPaint(value: unknown) {
  if (typeof value !== 'string' || value.length > 7800 || value === '') return ''
  return /^1\.[\dA-Za-z+/]+$/.test(value) ? value : ''
}

export function parsePonyConfig(data: string): PonyConfig | null {
  if (!data || data.length > 1_000_000) return null
  try {
    const source: unknown = JSON.parse(data)
    if (!source || typeof source !== 'object' || Array.isArray(source)) return null
    const input = source as Record<string, unknown>
    const result: Record<string, unknown> = {
      ...defaults,
      wingSegments: Array(7).fill(null),
      coatPatternColors: Array(2).fill(null),
      limbPatterns: [...defaults.limbPatterns],
      limbPatternLengths: Array(4).fill(''),
      limbPatternColors: Array(32).fill(null),
      frontManeDyeColors: Array(6).fill(null),
      backManeDyeColors: Array(6).fill(null),
      tailDyeColors: Array(6).fill(null)
    }

    for (const [key, fallback] of Object.entries(defaults)) {
      const value = input[key]
      if (key.endsWith('Color')) result[key] = ponyColor(value, String(fallback))
      else if (typeof fallback === 'boolean') result[key] = typeof value === 'boolean' ? value : fallback
      else if (key === 'name') result[key] = typeof value === 'string' && value.length <= 32 ? value : fallback
      else if (key === 'limbLinkVersion' || key === 'maneColorLinkVersion') {
        result[key] = typeof value === 'number' && Number.isFinite(value) ? value : fallback
      }
    }

    const config = result as PonyConfig
    config.frontManeStyle = styleId(input.frontManeStyle, 'frontMane')
    config.backManeStyle = styleId(input.backManeStyle, 'backMane')
    config.tailStyle = styleId(input.tailStyle, 'tail')
    config.eyeStyle = styleId(input.eyeStyle, 'eye')
    config.wingSegments = colorSlots(input.wingSegments, 7)
    config.coatPatternColors = colorSlots(input.coatPatternColors, 2)
    config.limbPatternColors = colorSlots(input.limbPatternColors, 32)
    config.limbPatterns = stringSlots(input.limbPatterns, 4,
      value => value === 'plain' || value === 'spots' || value === 'stripes' || value === 'rings')
    config.limbPatterns = config.limbPatterns.map(pattern => pattern || 'plain')
    config.limbPatternLengths = stringSlots(input.limbPatternLengths, 4,
      value => value === 'short' || value === 'long')
    config.coatPattern = input.coatPattern === 'spots' || input.coatPattern === 'stripes' ? input.coatPattern : 'plain'
    for (let leg = 0; leg < 4; leg++) {
      if (!config.limbPatternLengths[leg]) {
        config.limbPatternLengths[leg] = config.limbPatterns[leg] === 'spots' || config.limbPatterns[leg] === 'rings' ? 'short' : 'long'
      }
    }

    config.bodyShadingMode = input.bodyShadingMode === 'custom' ? 'soft' : input.bodyShadingMode === 'legacy' ? 'legacy' : 'soft'
    if (input.bodyShadingMode === 'custom') {
      config.bodyShadowColorLocked = false
      config.bodyHighlightColorLocked = false
    }
    config.maneShadingMode = input.maneShadingMode === 'legacy' ? 'legacy' : 'soft'
    if (config.maneDyeEnabled) config.maneDyeHidden = false
    if (typeof input.maneDyePreset !== 'string' || input.maneDyePreset !== 'stripe01') config.maneDyePreset = 'stripe01'
    config.bodyPaint = sanitizeBodyPaint(input.bodyPaint)
    config.satchelColor = config.satchelColorLocked ? '#8B4E00' : ponyColor(input.satchelColor, '#8B4E00')

    for (const part of ['frontMane', 'backMane', 'tail'] as const) {
      const colors = input[`${part}DyeColors`]
      config[`${part}DyeColors`] = Array.isArray(colors)
        ? colorSlots(colors, 6)
        : [null, null, null, config.maneDyeColor, part === 'backMane' ? config.maneDyeAccentColor : config.maneDyeColor, null]
    }
    if (config.maneColorLinkVersion <= 0) {
      config.backManeColorLocked = sameRgb(config.frontManeColor, config.backManeColor)
      config.tailColorLocked = sameRgb(config.frontManeColor, config.tailColor)
    }
    config.maneColorLinkVersion = 1
    if (config.backManeColorLocked) config.backManeColor = config.frontManeColor
    if (config.tailColorLocked) config.tailColor = config.frontManeColor

    if (config.limbLinkVersion <= 0) {
      config.frontSidesLinked = config.frontSidesLinked && sameLeg(config, 0, 1)
      config.hindSidesLinked = config.hindSidesLinked && sameLeg(config, 2, 3)
      config.hindLegsLinked = config.hindLegsLinked && config.frontSidesLinked === config.hindSidesLinked
        && sameLeg(config, 0, 2) && sameLeg(config, 1, 3)
    }
    syncLegLinks(config)

    config.cutieMarkLeft = decodeCutieMark(input.cutieMarkLeft) ? String(input.cutieMarkLeft) : ''
    config.cutieMarkRight = !config.cutieMarkLinked && decodeCutieMark(input.cutieMarkRight) ? String(input.cutieMarkRight) : ''
    return config
  } catch {
    return null
  }
}

export function ponyKind(config: PonyConfig) {
  if (config.showHorn && config.showWings) return '天角兽'
  if (config.showHorn) return '独角兽'
  return config.showWings ? '飞马' : '陆马'
}
