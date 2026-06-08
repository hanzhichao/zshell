export type AuthType = "password" | "key" | "key_password"

export interface Group {
  id: string
  name: string
  color: string
  created_at: string
}

export interface Host {
  id: string
  group_id: string | null
  label: string
  host: string
  port: number
  username: string
  auth_type: AuthType
  password_enc?: string
  private_key_enc?: string
  passphrase_enc?: string
  notes?: string
  tags: string
  created_at: string
  updated_at: string
  last_connected_at?: string
}

export interface SshSession {
  sessionId: string
  host: Host
  status: "connecting" | "connected" | "disconnected" | "error"
  view: "terminal" | "sftp"
}

export interface SftpEntry {
  name: string
  path: string
  is_dir: boolean
  size: number
  modified: number
  permissions: number
}

// params passed to Rust ssh_connect
export interface ConnectParams {
  host: string
  port: number
  username: string
  auth_type: AuthType
  password_enc?: string
  private_key_enc?: string
  passphrase_enc?: string
}
