const $ = (s) => document.querySelector(s)
const $$ = (s) => [...document.querySelectorAll(s)]
const icon = (name) => '<svg aria-hidden="true"><use href="#' + name + '"/></svg>'
const atom =
  '<svg viewBox="0 0 32 32"><circle cx="16" cy="16" fill="currentColor" stroke="none" r="2.6"/>' +
  [0, 60, -60]
    .map((a) => '<ellipse cx="16" cy="16" rx="15" ry="5.8" transform="rotate(' + a + ' 16 16)"/>')
    .join('') +
  '</svg>'
const braces =
  '<svg viewBox="0 0 32 32" style="stroke-width:2.5"><path d="M12 5Q7 5 7 10V12Q7 16 3 16Q7 16 7 20V22Q7 27 12 27M20 5Q25 5 25 10V12Q25 16 29 16Q25 16 25 20V22Q25 27 20 27"/></svg>'
// Each circuit crosses the edge of the product frame. Keep the four file glyphs unscaled.
function circuit(side, top, bottom, upper, lower) {
  const right = side === 'east',
    x = right ? 126 : 115,
    y = right ? 135 : 121
  const x2 = right ? 222 : 231,
    y2 = right ? 326 : 337
  const upperLine =
    'M-12 ' +
    (y - 52) +
    ' H16 C61 ' +
    (y - 52) +
    ' 45 ' +
    y +
    ' ' +
    (x - 24) +
    ' ' +
    y +
    ' H' +
    x +
    ' C' +
    (x + 102) +
    ' ' +
    y +
    ' ' +
    (x - 14) +
    ' ' +
    (y2 - 55) +
    ' ' +
    (x + 66) +
    ' ' +
    (y2 - 55) +
    ' H' +
    (x2 - 11) +
    ' C305 ' +
    (y2 - 55) +
    ' 276 418 371 418 S385 530 490 535'
  const lowerLine =
    'M-12 ' +
    (y2 - 93) +
    ' H33 C122 ' +
    (y2 - 93) +
    ' 80 ' +
    y2 +
    ' 183 ' +
    y2 +
    ' H' +
    x2 +
    ' C311 ' +
    y2 +
    ' 255 471 353 471 S412 554 505 554'
  const wire = (d, color, delay) => {
    const path = '<path d="' + d + '"'
    return (
      [-42, -19, 17, 38]
        .map(
          (n, i) =>
            path +
            ' transform="translate(0 ' +
            n +
            ')" stroke="' +
            color +
            '" opacity="' +
            [0.09, 0.17, 0.16, 0.08][i] +
            '"/>',
        )
        .join('') +
      path +
      ' stroke="' +
      color +
      '" opacity=".52"/>' +
      path +
      ' stroke="' +
      color +
      '" class="moving" pathLength="1" style="color:' +
      color +
      ';animation-delay:-' +
      delay +
      's"/>'
    )
  }
  const pin = (x, y, c) =>
    '<g transform="translate(' +
    x +
    ' ' +
    y +
    ')" style="color:' +
    c +
    '" class="joint"><circle r="5" stroke="currentColor" fill="#0a1115"/><circle r="2.4" fill="currentColor" stroke="none"/></g>'
  const node = (x, y, c, content) =>
    '<div class="node" style="left:' +
    x / 4.4 +
    '%;top:' +
    y / 5.5 +
    '%;--hue:' +
    c +
    ';--glow:' +
    c +
    '55">' +
    content +
    '</div>'
  const plus = (x, y) =>
    '<path d="M-4 0h8M0-4v8" transform="translate(' + x + ' ' + y + ')" stroke="#687d8e" opacity=".55"/>'
  const lowerColor = right ? '#b398ff' : '#56eaca'
  const upperColor = right ? '#929cbf' : '#67b9ff'
  $('.' + side).innerHTML =
    '<svg class="lines" viewBox="0 0 440 550" preserveAspectRatio="none">' +
    wire(upperLine, upperColor, right ? 2.8 : 4.5) +
    wire(lowerLine, lowerColor, right ? 5.1 : 1.8) +
    pin(x + 70, y2 - 55, upperColor) +
    pin(31, y2 - 93, lowerColor) +
    pin(366, 471, lowerColor) +
    plus(x2 + 25, 64) +
    plus(78, 390) +
    plus(208, 425) +
    '</svg>' +
    node(x, y, upper, top) +
    node(x2, y2, lower, bottom)
}
circuit('west', '<span class="lang">TS</span>', atom, '#61adff', '#57dfff')
circuit('east', '<span class="lang">JS</span>', braces, '#fadc71', '#b798ff')
const baseTexts = $$('[data-fa]').map((el) => [el, el.innerHTML])
const system =
  /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    ? 'mobile'
    : /Win/.test(navigator.platform)
      ? 'windows'
      : /Mac/.test(navigator.platform)
        ? 'macos'
        : /Linux/.test(navigator.platform)
          ? 'linux'
          : 'other'
const names = { macos: 'macOS', windows: 'Windows', linux: 'Linux' }
const get = $('#get')
const supported = window.downloads || {}
let nativeRelease = null
const releaseRepo = 'https://github.com/The3ePe1r/nexus-studio/releases'
const releaseAPI = 'https://api.github.com/repos/The3ePe1r/nexus-studio/releases/latest'
const isReleaseAsset = (a) =>
  typeof a.browser_download_url === 'string' &&
  a.browser_download_url.startsWith(releaseRepo + '/download/') &&
  typeof a.size === 'number' &&
  a.size > 0
function nativeDownload(os, name, arch, label) {
  const pattern = new RegExp(
    '^Nexus-Studio-[0-9.]+-' +
      { macos: 'mac', windows: 'win', linux: 'linux' }[os] +
      '-' +
      (arch === 'x64' ? '(x64|x86_64|amd64)' : 'arm64') +
      '\\.(exe|dmg|AppImage|deb)$',
  )
  const assets = nativeRelease.assets.filter((a) => pattern.test(a.name) && isReleaseAsset(a))
  return assets
    .map((a) => {
      const link = document.createElement('a')
      link.dir = 'ltr'
      link.href = a.browser_download_url
      link.setAttribute('download', '')
      const format = a.name.split('.').pop()
      link.setAttribute('aria-label', name + ' ' + label + ' ' + format)
      link.append(document.createTextNode(label))
      const small = document.createElement('small')
      small.textContent = format.toUpperCase() + ' · ' + Math.ceil(a.size / 1048576) + ' MB'
      link.append(small)
      link.insertAdjacentHTML('beforeend', icon('down'))
      return link.outerHTML
    })
    .join('')
}
const compact = window.compactRelease
if (compact) {
  $('#compact-release').hidden = false
  $('#lite-zip').href = compact.href
  $('#lite-zip span').textContent = 'ZIP · ' + (compact.bytes / 1048576).toFixed(1) + ' MB'
}
const langKey = 'nexus.language'
let fa = false
function translate(value) {
  fa = value
  document.documentElement.lang = fa ? 'fa' : 'en'
  document.documentElement.dir = fa ? 'rtl' : 'ltr'
  baseTexts.forEach(([el, en]) => {
    if (fa) el.textContent = el.dataset.fa
    else el.innerHTML = en
  })
  $('#language span').lang = fa ? 'en' : 'fa'
  document.title = fa
    ? 'نکسوس استودیو | محیط توسعه با ۱۴۴ حالت زبان و قالب'
    : 'Nexus Studio — A canvas IDE with 144 language modes'
  const mobile = system === 'mobile' || (!compact && !nativeRelease && !Object.keys(supported).length)
  const target = names[system] && innerWidth > 610 ? names[system] : ''
  get.href = mobile ? './ide/' : '#downloads'
  get.innerHTML =
    icon(mobile ? 'out' : 'down') +
    '<span>' +
    (mobile
      ? fa
        ? 'ورود به ادیتور'
        : 'Open in browser'
      : fa
        ? target
          ? 'دانلود برای ' + target
          : 'دانلود'
        : target
          ? 'Download for ' + target
          : 'Download') +
    '</span>'
  $('.platforms').innerHTML = Object.entries(names)
    .map(([os, name]) => {
      const ext = os === 'linux' ? '.tar.gz' : '.zip'
      return (
        '<article class="' +
        (system === os ? 'current' : '') +
        '"><h3 dir="ltr">' +
        icon(os) +
        name +
        '</h3>' +
        ['x64', 'arm64']
          .map((arch) => {
            const file = 'Nexus-Studio-' + os + '-' + arch + ext
            const label =
              os === 'macos'
                ? arch === 'x64'
                  ? 'Intel'
                  : 'Apple silicon'
                : arch === 'x64'
                  ? 'x64'
                  : 'ARM64'
            if (nativeRelease) return nativeDownload(os, name, arch, label)
            if (!supported[file])
              return (
                '<a aria-disabled="true">' +
                label +
                '<small>' +
                (fa ? 'ساخته نشده' : 'Not built') +
                '</small></a>'
              )
            return (
              '<a dir="ltr" aria-label="' +
              name +
              ' ' +
              label +
              '" href="downloads/' +
              file +
              '" download>' +
              label +
              '<small>' +
              ext.slice(1).toUpperCase() +
              ' · ' +
              Math.ceil(supported[file] / 1048576) +
              ' MB</small>' +
              icon('down') +
              '</a>'
            )
          })
          .join('') +
        '</article>'
      )
    })
    .join('')
  $('.checksum').hidden =
    $('.security').hidden =
    $('.platforms').hidden =
      !nativeRelease && !Object.keys(supported).length
  if (nativeRelease) {
    const checksum = nativeRelease.assets.find((a) => a.name === 'SHA256SUMS.txt' && isReleaseAsset(a))
    $('.checksum').hidden = !checksum
    if (checksum) $('.checksum').href = checksum.browser_download_url
    $('#compact-release').hidden = true
    $('.security').textContent = fa
      ? 'نصب‌کننده‌های مستقل؛ به Node.js نیاز ندارند. ویندوز بدون امضای ناشر و مک با امضای محلی و بدون تأیید اپل ارائه می‌شوند.'
      : 'Standalone installers; no Node.js required. Windows is unsigned. macOS is ad-hoc signed and not notarized.'
  }
}
const requested = new URLSearchParams(location.search).get('lang')
translate((requested || localStorage.getItem(langKey)) === 'fa')
if (location.protocol === 'https:') {
  fetch(releaseAPI, { credentials: 'omit' })
    .then((response) => (response.ok ? response.json() : null))
    .then((release) => {
      if (
        !release ||
        release.tag_name !== $('.version').textContent.trim() ||
        !Array.isArray(release.assets) ||
        !release.assets.some(
          (a) =>
            /^Nexus-Studio-[0-9.]+-(mac|win|linux)-(x64|x86_64|amd64|arm64)\.(exe|dmg|AppImage|deb)$/.test(
              a.name,
            ) && isReleaseAsset(a),
        )
      )
        return
      nativeRelease = release
      translate(fa)
    })
    .catch(() => {})
}
matchMedia('(max-width:610px)').addEventListener('change', () => translate(fa))
$('#language').onclick = () => {
  translate(!fa)
  localStorage.setItem(langKey, fa ? 'fa' : 'en')
  const url = new URL(location.href)
  if (url.searchParams.has('lang')) {
    url.searchParams.set('lang', fa ? 'fa' : 'en')
    history.replaceState(null, '', url)
  }
}
function menu(open) {
  $('#nav-links').classList.toggle('visible', open)
  $('#menu').setAttribute('aria-expanded', String(open))
}
$('#menu').onclick = () => menu($('#menu').getAttribute('aria-expanded') === 'false')
document.addEventListener('click', (e) => {
  if (!e.target.closest('#menu')) menu(false)
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') menu(false)
})
const preview = $('#viewer'),
  video = preview.querySelector('video'),
  image = preview.querySelector('img')
function show(img) {
  video.hidden = !!img
  image.hidden = !img
  if (img) {
    image.src = img.src
    image.alt = img.alt
  }
  preview.showModal()
  if (!img) {
    video.currentTime = 0
    video.play().catch(() => {})
  }
}
$$('[data-play]').forEach((el) => (el.onclick = () => show()))
$$('[data-zoom]').forEach((el) => (el.onclick = () => show(el.querySelector('img'))))
preview.addEventListener('close', () => video.pause())
preview.addEventListener('click', (e) => {
  if (e.target === preview) preview.close()
})
$$('[data-mode]').forEach(
  (btn) =>
    (btn.onclick = () => {
      $$('[data-mode]').forEach((t) => t.setAttribute('aria-pressed', String(t === btn)))
      const img = $('#feature-image')
      img.src = 'assets/' + btn.dataset.mode + '.png'
      img.alt = btn.textContent
      if (!matchMedia('(prefers-reduced-motion:reduce)').matches)
        img.animate(
          [
            { opacity: 0.45, scale: '.99' },
            { opacity: 1, scale: '1' },
          ],
          { duration: 320 },
        )
    }),
)
