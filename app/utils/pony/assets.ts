import type { Animation, DyeMask, Geometry, PonyAssets, PonyStyleAssets, StyleDefinition, StyleSurfaces } from './types'

const assets = new Map<string, Promise<PonyAssets>>()
const masks = new Map<string, Promise<DyeMask>>()

function assetUrl(baseURL: string, path: string) {
  return `${baseURL.replace(/\/$/, '')}/pony/${path}`
}

async function loadJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { signal: AbortSignal.timeout(20_000) })
  if (!response.ok) throw new Error('模型资源加载失败')
  return response.json()
}

async function loadFirstJson<T>(urls: string[]) {
  let error: unknown
  for (const url of urls) {
    try {
      return await loadJson<T>(url)
    } catch (failure) {
      error = failure
    }
  }
  throw error instanceof Error ? error : new Error('模型资源加载失败')
}

function loadImage(url: string): Promise<ImageData> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    const timer = window.setTimeout(() => {
      image.onload = null
      image.onerror = null
      image.src = ''
      reject(new Error('贴图加载超时'))
    }, 20_000)
    image.onload = () => {
      window.clearTimeout(timer)
      try {
        const canvas = document.createElement('canvas')
        canvas.width = image.naturalWidth
        canvas.height = image.naturalHeight
        const context = canvas.getContext('2d', { willReadFrequently: true })
        if (!context) throw new Error('无法读取模型贴图')
        context.drawImage(image, 0, 0)
        resolve(context.getImageData(0, 0, canvas.width, canvas.height))
      } catch (error) {
        reject(error)
      }
    }
    image.onerror = () => {
      window.clearTimeout(timer)
      reject(new Error('贴图加载失败'))
    }
    image.src = url
  })
}

async function loadStyle(baseURL: string, id: string): Promise<PonyStyleAssets> {
  const [model, definition, dye, surfaces, texture] = await Promise.all([
    loadJson<{ bones: Geometry['bones'] }>(assetUrl(baseURL, `styles/${id}/model.json`)),
    loadJson<StyleDefinition>(assetUrl(baseURL, `styles/${id}/style.json`)),
    loadJson<DyeMask>(assetUrl(baseURL, `styles/${id}/dye.json`)),
    loadJson<StyleSurfaces>(assetUrl(baseURL, `styles/${id}/surfaces.json`)),
    loadImage(assetUrl(baseURL, `styles/${id}/texture.png`))
  ])
  return {
    geometry: { description: { texture_width: 128, texture_height: 128 }, bones: model.bones },
    definition,
    dye,
    surfaces,
    texture
  }
}

export function loadPonyAssets(baseURL: string) {
  let pending = assets.get(baseURL)
  if (!pending) {
    pending = Promise.all([
      loadJson<{ 'minecraft:geometry': Geometry[] }>(assetUrl(baseURL, 'geo/mare_geo.json')),
      loadFirstJson<{ animations: Record<string, Animation> }>([
        assetUrl(baseURL, 'animations/mare.animation.json'),
        assetUrl(baseURL, 'animations/mare_animation.json')
      ]),
      loadImage(assetUrl(baseURL, 'textures/entity/base.png')),
      loadImage(assetUrl(baseURL, 'textures/entity/mane.png')),
      loadJson<{ version: number, styles: string[] }>(assetUrl(baseURL, 'styles/index.json'))
    ]).then(async ([model, animation, base, mane, index]) => {
      const geometry = model['minecraft:geometry'][0]
      if (!geometry?.bones.length) throw new Error('模型数据无效')
      if (index.version !== 1 || !Array.isArray(index.styles) || !index.styles.length) throw new Error('款式清单无效')
      const styles = await Promise.all(index.styles.map(async id => [id, await loadStyle(baseURL, id)] as const))
      return { geometry, animations: animation.animations, base, mane, styles: Object.fromEntries(styles) }
    }).catch((error) => {
      assets.delete(baseURL)
      throw error
    })
    assets.set(baseURL, pending)
  }
  return pending
}

export function loadDyeMask(style: string, baseURL: string) {
  const url = assetUrl(baseURL, `styles/${style}/dye.json`)
  let pending = masks.get(url)
  if (!pending) {
    pending = loadFirstJson<DyeMask>([
      url,
      assetUrl(baseURL, `mane_dyes/${style === '01' ? 'stripe01' : `style${style}`}.json`)
    ]).catch((error) => {
      masks.delete(url)
      throw error
    })
    masks.set(url, pending)
  }
  return pending
}
