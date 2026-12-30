import { resolveLocal, type Sources } from './model'
export function inspectJSON(path: string, files: Sources) {
  try {
    const data = JSON.parse(files[path])
    const schemaPath =
      typeof data?.$schema === 'string'
        ? resolveLocal(path, data.$schema, new Set(Object.keys(files)))
        : undefined
    let count = 0
    function validate(v: any, s: any, k: string) {
      if (++count > 5000) throw Error('Schema check limit exceeded')
      if (!s || typeof s !== 'object') throw Error('Unsupported schema')
      const valid =
        s.type === 'integer'
          ? Number.isInteger(v)
          : !s.type || s.type === (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v)
      if (!valid) throw Error(k + ' must be ' + s.type)
      if (s.enum && !s.enum.includes(v)) throw Error(k + ' is outside the enum')
      if (Array.isArray(v) && s.items) v.forEach((item, i) => validate(item, s.items, k + '[' + i + ']'))
      if (v && typeof v === 'object') {
        for (const name of s.required ?? [])
          if (!Object.hasOwn(v, name)) throw Error(k + ' requires ' + name)
        for (const [name, child] of Object.entries(s.properties ?? {}))
          if (Object.hasOwn(v, name)) validate(v[name], child, k + '.' + name)
      }
    }
    if (schemaPath) validate(data, JSON.parse(files[schemaPath]), '$')
    return {
      data,
      status: schemaPath
        ? 'Basic schema checks passed'
        : data?.$schema
          ? 'Valid JSON · schema unavailable'
          : 'Valid JSON',
    }
  } catch (e) {
    return { error: (e as Error).message }
  }
}
