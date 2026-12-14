let statusTimer = null

async function ping(keira) {
  try {
    await keira.invoke('get_discord_presence_status')
  } catch {
    // Presence refresh is best-effort; the next ping retries automatically.
  }
}

export default {
  async activate(keira) {
    let intervalMs = 30000
    try {
      const status = await keira.invoke('get_discord_presence_status')
      const configured = Number(status?.pingIntervalSeconds ?? 30)
      intervalMs = Math.max(configured * 1000, 30000)
    } catch {
      // Keep the default interval when the host is unavailable.
    }

    if (statusTimer) clearInterval(statusTimer)
    statusTimer = setInterval(() => ping(keira), intervalMs)
  },

  deactivate() {
    if (statusTimer) {
      clearInterval(statusTimer)
      statusTimer = null
    }
  }
}
