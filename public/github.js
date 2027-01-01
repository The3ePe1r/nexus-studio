const code = new URL(location.href).searchParams.get('code')
history.replaceState(null, '', location.pathname)
if (code && /^[a-z0-9-]{24,128}$/i.test(code)) {
  const message = document.querySelector('#message')
  const section = document.querySelector('section')
  message.textContent = 'Return to Nexus Studio. If asked, paste the one-time sign-in code below.'
  section.hidden = false
  document.querySelector('code').textContent = code
  document.querySelector('button').onclick = async (e) => {
    const button = e.currentTarget
    try {
      await navigator.clipboard.writeText(code)
      button.textContent = 'Copied'
    } catch {
      button.textContent = 'Select the code to copy it'
    }
  }
  if ('BroadcastChannel' in window) {
    const channel = new BroadcastChannel('nexus.github.sign-in')
    channel.onmessage = (e) => {
      if (e.data !== 'signed-in') return
      section.remove()
      message.textContent = 'Signed in. You can close this tab and return to Nexus Studio.'
      channel.close()
      window.close()
    }
    channel.postMessage({ code })
  }
}
