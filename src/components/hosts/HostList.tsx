"use client"
import { useState } from "react"
import { invoke } from "@tauri-apps/api/core"
import { useStore } from "@/lib/store"
import { cn } from "@/lib/utils"
import type { Group, Host, SshSession } from "@/lib/types"
import { createHost, updateHost, deleteHost, touchHost } from "@/lib/db"
import { HostDialog } from "./HostDialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Plus,
  LayoutGrid,
  Table,
  MoreVertical,
  Terminal,
  FolderOpen,
  Pencil,
  Trash2,
  Server,
  Key,
  Lock,
  Search,
} from "lucide-react"
import { Input } from "@/components/ui/input"
import { toast } from "sonner"

export function HostList() {
  const {
    hosts,
    groups,
    selectedGroupId,
    viewMode,
    setViewMode,
    addHost,
    updateHostInStore,
    removeHost,
    addSession,
  } = useStore()

  const [search, setSearch] = useState("")
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editHost, setEditHost] = useState<Host | null>(null)

  const filtered = hosts.filter((h) => {
    const matchGroup = selectedGroupId === null || h.group_id === selectedGroupId
    const q = search.toLowerCase()
    const matchSearch =
      !q ||
      h.label.toLowerCase().includes(q) ||
      h.host.toLowerCase().includes(q) ||
      h.username.toLowerCase().includes(q)
    return matchGroup && matchSearch
  })

  const groupLabel = selectedGroupId
    ? groups.find((g) => g.id === selectedGroupId)?.name ?? "Group"
    : "All Hosts"

  async function handleSave(data: Partial<Host>) {
    if (editHost) {
      await updateHost(editHost.id, data)
      updateHostInStore(editHost.id, data)
      setEditHost(null)
    } else {
      const h = await createHost(data as Omit<Host, "id" | "created_at" | "updated_at">)
      addHost(h)
    }
  }

  async function handleDelete(host: Host) {
    await deleteHost(host.id)
    removeHost(host.id)
  }

  async function handleConnect(host: Host, view: "terminal" | "sftp" = "terminal") {
    const session: SshSession = {
      sessionId: crypto.randomUUID(),
      host,
      status: "connecting",
      view,
    }
    addSession(session)

    try {
      const sessionId = await invoke<string>("ssh_connect", {
        params: {
          host: host.host,
          port: host.port,
          username: host.username,
          auth_type: host.auth_type,
          password_enc: host.password_enc,
          private_key_enc: host.private_key_enc,
          passphrase_enc: host.passphrase_enc,
        },
      })
      // Replace temp id with real session id
      const { updateSession, removeSession } = useStore.getState()
      removeSession(session.sessionId)
      const { addSession: add } = useStore.getState()
      add({ ...session, sessionId, status: "connected" })
      await touchHost(host.id)
    } catch (e) {
      const { updateSession } = useStore.getState()
      updateSession(session.sessionId, { status: "error" })
      toast.error(`Connection failed: ${e}`)
    }
  }

  return (
    <div className="flex flex-col h-full">
      {/* Toolbar */}
      <div className="flex items-center gap-3 px-4 py-3 border-b border-border shrink-0">
        <h2 className="text-sm font-semibold">{groupLabel}</h2>
        <span className="text-xs text-muted-foreground">{filtered.length} hosts</span>

        <div className="relative ml-2 flex-1 max-w-xs">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search hosts…"
            className="pl-8 h-8 text-sm"
          />
        </div>

        <div className="ml-auto flex items-center gap-1">
          <Button
            variant={viewMode === "card" ? "secondary" : "ghost"}
            size="icon"
            className="size-8"
            onClick={() => setViewMode("card")}
          >
            <LayoutGrid className="size-3.5" />
          </Button>
          <Button
            variant={viewMode === "table" ? "secondary" : "ghost"}
            size="icon"
            className="size-8"
            onClick={() => setViewMode("table")}
          >
            <Table className="size-3.5" />
          </Button>
          <Button
            size="sm"
            className="ml-2 gap-1.5"
            onClick={() => { setEditHost(null); setDialogOpen(true) }}
          >
            <Plus className="size-3.5" />
            New Host
          </Button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4">
        {filtered.length === 0 ? (
          <EmptyState onAdd={() => setDialogOpen(true)} />
        ) : viewMode === "card" ? (
          <CardView
            hosts={filtered}
            groups={groups}
            onConnect={handleConnect}
            onEdit={(h) => { setEditHost(h); setDialogOpen(true) }}
            onDelete={handleDelete}
          />
        ) : (
          <TableView
            hosts={filtered}
            groups={groups}
            onConnect={handleConnect}
            onEdit={(h) => { setEditHost(h); setDialogOpen(true) }}
            onDelete={handleDelete}
          />
        )}
      </div>

      <HostDialog
        open={dialogOpen}
        host={editHost}
        onOpenChange={(o) => { setDialogOpen(o); if (!o) setEditHost(null) }}
        onSave={handleSave}
      />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Card view
// ---------------------------------------------------------------------------

function CardView({ hosts, groups, onConnect, onEdit, onDelete }: {
  hosts: Host[]
  groups: Group[]
  onConnect: (h: Host, view?: "terminal" | "sftp") => void
  onEdit: (h: Host) => void
  onDelete: (h: Host) => void
}) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-3">
      {hosts.map((h) => {
        const group = groups.find((g) => g.id === h.group_id)
        return (
          <HostCard
            key={h.id}
            host={h}
            group={group}
            onConnect={onConnect}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        )
      })}
    </div>
  )
}

function HostCard({ host, group, onConnect, onEdit, onDelete }: {
  host: Host
  group?: Group
  onConnect: (h: Host, view?: "terminal" | "sftp") => void
  onEdit: (h: Host) => void
  onDelete: (h: Host) => void
}) {
  return (
    <div className="bg-card border border-border rounded-lg p-4 flex flex-col gap-3 hover:border-primary/50 hover:shadow-sm transition-all group">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="size-8 rounded-md bg-primary/10 flex items-center justify-center shrink-0">
            <Server className="size-4 text-primary" />
          </div>
          <div className="min-w-0">
            <p className="font-medium text-sm truncate">{host.label}</p>
            <p className="text-xs text-muted-foreground truncate">
              {host.username}@{host.host}:{host.port}
            </p>
          </div>
        </div>
        <HostMenu host={host} onEdit={onEdit} onDelete={onDelete} onConnect={onConnect} />
      </div>

      {/* Badges */}
      <div className="flex items-center gap-1.5 flex-wrap">
        <AuthBadge type={host.auth_type} />
        {group && (
          <Badge variant="outline" className="text-xs h-5 gap-1 px-1.5">
            <span className="size-1.5 rounded-full" style={{ background: group.color }} />
            {group.name}
          </Badge>
        )}
      </div>

      {/* Connect buttons */}
      <div className="flex gap-2 mt-auto pt-1">
        <Button
          size="sm"
          className="flex-1 gap-1.5 h-7 text-xs"
          onClick={() => onConnect(host, "terminal")}
        >
          <Terminal className="size-3" />
          Connect
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="gap-1.5 h-7 text-xs px-2"
          onClick={() => onConnect(host, "sftp")}
        >
          <FolderOpen className="size-3" />
          SFTP
        </Button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Table view
// ---------------------------------------------------------------------------

function TableView({ hosts, groups, onConnect, onEdit, onDelete }: {
  hosts: Host[]
  groups: Group[]
  onConnect: (h: Host, view?: "terminal" | "sftp") => void
  onEdit: (h: Host) => void
  onDelete: (h: Host) => void
}) {
  return (
    <div className="rounded-lg border border-border overflow-hidden">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-muted/50 border-b border-border">
            <th className="text-left px-4 py-2.5 font-medium text-muted-foreground">Label</th>
            <th className="text-left px-4 py-2.5 font-medium text-muted-foreground">Host</th>
            <th className="text-left px-4 py-2.5 font-medium text-muted-foreground">User</th>
            <th className="text-left px-4 py-2.5 font-medium text-muted-foreground">Auth</th>
            <th className="text-left px-4 py-2.5 font-medium text-muted-foreground">Group</th>
            <th className="px-4 py-2.5" />
          </tr>
        </thead>
        <tbody>
          {hosts.map((host, i) => {
            const group = groups.find((g) => g.id === host.group_id)
            return (
              <tr
                key={host.id}
                className={cn(
                  "border-b border-border last:border-0 hover:bg-muted/30 transition-colors",
                  i % 2 === 0 ? "" : "bg-muted/10",
                )}
              >
                <td className="px-4 py-2.5 font-medium">{host.label}</td>
                <td className="px-4 py-2.5 text-muted-foreground font-mono text-xs">
                  {host.host}:{host.port}
                </td>
                <td className="px-4 py-2.5 text-muted-foreground">{host.username}</td>
                <td className="px-4 py-2.5">
                  <AuthBadge type={host.auth_type} />
                </td>
                <td className="px-4 py-2.5">
                  {group ? (
                    <Badge variant="outline" className="text-xs h-5 gap-1 px-1.5">
                      <span className="size-1.5 rounded-full" style={{ background: group.color }} />
                      {group.name}
                    </Badge>
                  ) : (
                    <span className="text-muted-foreground text-xs">—</span>
                  )}
                </td>
                <td className="px-4 py-2.5">
                  <div className="flex items-center justify-end gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs gap-1"
                      onClick={() => onConnect(host, "terminal")}
                    >
                      <Terminal className="size-3" />
                      SSH
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs gap-1"
                      onClick={() => onConnect(host, "sftp")}
                    >
                      <FolderOpen className="size-3" />
                      SFTP
                    </Button>
                    <HostMenu host={host} onEdit={onEdit} onDelete={onDelete} onConnect={onConnect} />
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

function HostMenu({ host, onEdit, onDelete, onConnect }: {
  host: Host
  onEdit: (h: Host) => void
  onDelete: (h: Host) => void
  onConnect: (h: Host, view?: "terminal" | "sftp") => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="size-7 shrink-0">
          <MoreVertical className="size-3.5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => onConnect(host, "terminal")}>
          <Terminal className="size-3.5 mr-2" />
          Connect SSH
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onConnect(host, "sftp")}>
          <FolderOpen className="size-3.5 mr-2" />
          Open SFTP
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => onEdit(host)}>
          <Pencil className="size-3.5 mr-2" />
          Edit
        </DropdownMenuItem>
        <DropdownMenuItem
          className="text-destructive focus:text-destructive"
          onClick={() => onDelete(host)}
        >
          <Trash2 className="size-3.5 mr-2" />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function AuthBadge({ type }: { type: string }) {
  const map = {
    password: { label: "Password", icon: Lock, color: "text-orange-500" },
    key: { label: "Key", icon: Key, color: "text-green-500" },
    key_password: { label: "Key+Pass", icon: Key, color: "text-blue-500" },
  } as const
  const info = map[type as keyof typeof map] ?? map.password
  const Icon = info.icon
  return (
    <Badge variant="secondary" className="text-xs h-5 gap-1 px-1.5 font-normal">
      <Icon className={cn("size-3", info.color)} />
      {info.label}
    </Badge>
  )
}

function EmptyState({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center h-64 text-center gap-4">
      <div className="size-16 rounded-2xl bg-muted flex items-center justify-center">
        <Server className="size-8 text-muted-foreground" />
      </div>
      <div>
        <p className="font-medium text-base">No hosts yet</p>
        <p className="text-sm text-muted-foreground mt-1">Add your first SSH server to get started</p>
      </div>
      <Button onClick={onAdd} className="gap-1.5">
        <Plus className="size-4" />
        Add Host
      </Button>
    </div>
  )
}
