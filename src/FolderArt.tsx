import { useId } from 'react'
import {
  Braces,
  CodeXml,
  Component,
  Database,
  FlaskConical,
  Images,
  Layers3,
  Palette,
  Type,
  Zap,
} from 'lucide-react'
const symbols = [
  { icon: CodeXml, color: '#68b6ff', pattern: /^(api|routes?|controllers?|backend|server)$/i },
  { icon: Component, color: '#b59afb', pattern: /^(components?|views?|ui|pages?|layouts?|widgets?)$/i },
  { icon: Braces, color: '#ffb669', pattern: /^(lib|utils?|helpers?|shared|tools?|packages?)$/i },
  { icon: Type, color: '#5ad6ba', pattern: /^(types?|interfaces?|typings|definitions?)$/i },
  { icon: FlaskConical, color: '#f68da4', pattern: /^(tests?|specs?|__tests__|fixtures?|mocks?)$/i },
  { icon: Zap, color: '#f4cc64', pattern: /^(hooks?|events?|actions?|scripts?)$/i },
  { icon: Images, color: '#86c8f9', pattern: /^(images?|assets?|media|public|icons?)$/i },
  { icon: Palette, color: '#ef94d0', pattern: /^(styles?|css|themes?|fonts?)$/i },
  { icon: Database, color: '#95d48b', pattern: /^(db|data|models?|storage|store|schemas?)$/i },
  { icon: Layers3, color: '#61d7cd', pattern: /^(src|app|client|core)$/i },
]
function appearance(name: string) {
  const known = symbols.find((item) => item.pattern.test(name))
  if (known) return known
  const hash = Array.from(name).reduce((sum, c) => (sum * 31 + c.codePointAt(0)!) >>> 0, 0)
  return { icon: null, color: symbols[hash % symbols.length].color }
}
export function FolderArt({ name, small = false }: { name: string; small?: boolean }) {
  const { color, icon: Icon } = appearance(name)
  const id = useId()
  if (small)
    return (
      <svg width="19" height="17" viewBox="0 0 22 18" aria-hidden="true" color={color}>
        <path
          d="M1 4Q1 1 4 1H8L11 4H18Q21 4 21 7V14Q21 17 18 17H4Q1 17 1 14Z"
          fill="currentColor"
          opacity=".65"
        />
        <path d="M1 7Q1 6 3 6H19Q21 6 21 8V14Q21 17 18 17H4Q1 17 1 14Z" fill="currentColor" />
      </svg>
    )
  return (
    <svg
      viewBox="0 0 84 66"
      width="72"
      height="56"
      className="folder-art"
      style={{ color }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={id} x1="0" x2=".28" y1="0" y2="1">
          <stop offset="0" stopColor="white" stopOpacity=".25" />
          <stop offset=".45" stopColor="white" stopOpacity=".02" />
          <stop offset="1" stopColor="#0d1438" stopOpacity=".13" />
        </linearGradient>
      </defs>
      <path
        d="M5 12Q5 5 12 5H30Q33 5 35 7L40 12H72Q79 12 79 19V53Q79 61 71 61H13Q5 61 5 53Z"
        fill="currentColor"
      />
      <path
        d="M5 12Q5 5 12 5H30Q33 5 35 7L40 12H72Q79 12 79 19V53Q79 61 71 61H13Q5 61 5 53Z"
        fill="#121832"
        opacity=".32"
      />
      <g className="folder-papers">
        <rect
          x="11"
          y="13"
          width="60"
          height="33"
          rx="4"
          fill="currentColor"
          transform="rotate(-5 41 30)"
        />
        <rect x="12" y="16" width="61" height="33" rx="4" fill="#f3f5ff" transform="rotate(-3 43 32)" />
        <path d="M17 20H39" stroke="#828caa" strokeOpacity=".4" />
      </g>
      <g className="folder-cover">
        <defs>
          <path
            id={id + 'front'}
            d="M3 27C2.6 23 5 21 9 21H34Q37 21 40 19L44 17Q46 16 50 16H75C79 16 81.5 18 81 22L78 54Q77.5 61 70 61H14Q7 61 6 54Z"
          />
        </defs>
        <use href={'#' + id + 'front'} fill="currentColor" />
        <use href={'#' + id + 'front'} fill={'url(#' + id + ')'} />
        <path
          d="M3.5 28Q2 21.5 9 21.5H34Q37 21.5 40 19.5L44 17.5Q46 16.5 50 16.5H75Q81 16.5 80.5 22"
          fill="none"
          stroke="#fff"
          strokeWidth="1.2"
          opacity=".36"
        />
        {Icon && <Icon x={30} y={28} size={24} stroke="#101c37" strokeWidth={2} opacity=".58" />}
      </g>
    </svg>
  )
}
