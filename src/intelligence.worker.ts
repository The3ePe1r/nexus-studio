import { Language } from '../core/language'
import type { Request } from '../core/model'
import es5 from 'typescript/lib/lib.es5.d.ts?raw'
import promises from 'typescript/lib/lib.es2015.promise.d.ts?raw'
import dom from 'typescript/lib/lib.dom.d.ts?raw'
let engine: Language
self.onmessage = ({ data: { id, request: r } }: MessageEvent<{ id: number; request: Request }>) => {
  try {
    if (r.type === 'init') {
      engine?.service.dispose()
      engine = new Language(r.files, {
        'lib.es5.d.ts': es5,
        'lib.es2015.promise.d.ts': promises,
        'lib.dom.d.ts': dom,
      })
    }
    if (r.type === 'edit') engine.edit(r.files)
    const result =
      r.type === 'init' || r.type === 'edit'
        ? engine.graph()
        : r.type === 'wire'
          ? engine.wire(r.wire)
          : engine.query(r)
    self.postMessage({ id, result })
  } catch (err) {
    self.postMessage({ id, error: (err as Error).message })
  }
}
