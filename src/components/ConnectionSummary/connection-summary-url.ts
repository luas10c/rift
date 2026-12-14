export function buildConnectionUrl(username: string, host: string, port: number | string, database: string): string {
  const user = username.trim() ? encodeURIComponent(username.trim()) : 'root'
  const hostPart = host.trim() || '127.0.0.1'
  const portPart = String(port).trim() || '3306'
  const dbPart = database.trim() ? `/${encodeURIComponent(database.trim())}` : ''
  return `mysql://${user}@${hostPart}:${portPart}${dbPart}`
}
