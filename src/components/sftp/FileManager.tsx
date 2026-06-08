"use client"
import { useState, useEffect, useCallback } from "react"
import { invoke } from "@tauri-apps/api/core"
import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog"
import type { Host, SftpEntry } from "@/lib/types"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Folder,
  File,
  ChevronRight,
  ArrowLeft,
  Upload,
  Download,
  RefreshCw,
  Plus,
  Trash2,
  Loader2,
  Home,
} from "lucide-react"
import { toast } from "sonner"

interface Props {
  host: Host
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return "—"
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatDate(ts: number): string {
  if (!ts) return "—"
  return new Date(ts * 1000).toLocaleDateString()
}

export function FileManager({ host }: Props) {
  const [path, setPath] = useState("/")
  const [pathInput, setPathInput] = useState("/")
  const [entries, setEntries] = useState<SftpEntry[]>([])
  const [loading, setLoading] = useState(false)
  const [selected, setSelected] = useState<SftpEntry | null>(null)
  const [history, setHistory] = useState<string[]>([])

  const params = {
    host: host.host,
    port: host.port,
    username: host.username,
    auth_type: host.auth_type,
    password_enc: host.password_enc,
    private_key_enc: host.private_key_enc,
    passphrase_enc: host.passphrase_enc,
  }

  const loadDir = useCallback(
    async (p: string) => {
      setLoading(true)
      setSelected(null)
      try {
        const list = await invoke<SftpEntry[]>("sftp_list_dir", { params, path: p })
        setEntries(list)
        setPath(p)
        setPathInput(p)
      } catch (e) {
        toast.error(`Failed to list directory: ${e}`)
      } finally {
        setLoading(false)
      }
    },
    [host.host, host.port],
  )

  useEffect(() => {
    loadDir("/")
  }, [])

  function navigate(entry: SftpEntry) {
    if (entry.is_dir) {
      setHistory((h) => [...h, path])
      loadDir(entry.path)
    }
  }

  function goBack() {
    const prev = history[history.length - 1]
    if (prev) {
      setHistory((h) => h.slice(0, -1))
      loadDir(prev)
    }
  }

  async function handleDownload() {
    if (!selected || selected.is_dir) return
    const dest = await saveDialog({ defaultPath: selected.name })
    if (!dest) return
    try {
      await invoke("sftp_download", { params, remotePath: selected.path, localPath: dest })
      toast.success(`Downloaded ${selected.name}`)
    } catch (e) {
      toast.error(`Download failed: ${e}`)
    }
  }

  async function handleUpload() {
    const files = await openDialog({ multiple: true })
    if (!files) return
    const list = Array.isArray(files) ? files : [files]
    for (const file of list) {
      const name = file.split("/").pop() ?? file
      const remotePath = `${path.replace(/\/$/, "")}/${name}`
      try {
        await invoke("sftp_upload", { params, localPath: file, remotePath })
        toast.success(`Uploaded ${name}`)
      } catch (e) {
        toast.error(`Upload ${name} failed: ${e}`)
      }
    }
    loadDir(path)
  }

  async function handleDelete() {
    if (!selected) return
    try {
      await invoke("sftp_delete", { params, remotePath: selected.path, isDir: selected.is_dir })
      toast.success(`Deleted ${selected.name}`)
      setSelected(null)
      loadDir(path)
    } catch (e) {
      toast.error(`Delete failed: ${e}`)
    }
  }

  async function handleMkdir() {
    const name = prompt("Folder name:")
    if (!name?.trim()) return
    const remotePath = `${path.replace(/\/$/, "")}/${name.trim()}`
    try {
      await invoke("sftp_mkdir", { params, remotePath })
      toast.success(`Created ${name}`)
      loadDir(path)
    } catch (e) {
      toast.error(`Create folder failed: ${e}`)
    }
  }

  return (
    <div className="flex flex-col h-full bg-background">
      {/* Toolbar */}
      <div className="flex items-center gap-2 px-3 py-2 border-b border-border shrink-0">
        <Button
          variant="ghost"
          size="icon"
          className="size-7"
          onClick={goBack}
          disabled={history.length === 0}
        >
          <ArrowLeft className="size-3.5" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="size-7"
          onClick={() => { setHistory([]); loadDir("/") }}
        >
          <Home className="size-3.5" />
        </Button>
        <form
          className="flex-1 flex gap-1"
          onSubmit={(e) => { e.preventDefault(); setHistory((h) => [...h, path]); loadDir(pathInput) }}
        >
          <Input
            value={pathInput}
            onChange={(e) => setPathInput(e.target.value)}
            className="h-7 text-xs font-mono"
          />
        </form>
        <Button variant="ghost" size="icon" className="size-7" onClick={() => loadDir(path)}>
          <RefreshCw className={cn("size-3.5", loading && "animate-spin")} />
        </Button>
      </div>

      {/* Action bar */}
      <div className="flex items-center gap-1.5 px-3 py-1.5 border-b border-border shrink-0 bg-muted/30">
        <Button size="sm" variant="outline" className="gap-1.5 h-7 text-xs" onClick={handleUpload}>
          <Upload className="size-3" /> Upload
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="gap-1.5 h-7 text-xs"
          onClick={handleDownload}
          disabled={!selected || selected.is_dir}
        >
          <Download className="size-3" /> Download
        </Button>
        <Button size="sm" variant="outline" className="gap-1.5 h-7 text-xs" onClick={handleMkdir}>
          <Plus className="size-3" /> New Folder
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="gap-1.5 h-7 text-xs text-destructive hover:text-destructive"
          onClick={handleDelete}
          disabled={!selected}
        >
          <Trash2 className="size-3" /> Delete
        </Button>
      </div>

      {/* File list */}
      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex items-center justify-center h-32">
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-muted/80 backdrop-blur-sm">
              <tr>
                <th className="text-left px-4 py-2 font-medium text-muted-foreground text-xs">Name</th>
                <th className="text-right px-4 py-2 font-medium text-muted-foreground text-xs w-24">Size</th>
                <th className="text-left px-4 py-2 font-medium text-muted-foreground text-xs w-28">Modified</th>
                <th className="text-left px-4 py-2 font-medium text-muted-foreground text-xs w-24">Permissions</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr
                  key={entry.path}
                  onClick={() => setSelected(entry === selected ? null : entry)}
                  onDoubleClick={() => navigate(entry)}
                  className={cn(
                    "border-b border-border/50 last:border-0 cursor-pointer transition-colors",
                    selected?.path === entry.path
                      ? "bg-primary/10"
                      : "hover:bg-muted/40",
                  )}
                >
                  <td className="px-4 py-1.5 flex items-center gap-2">
                    {entry.is_dir ? (
                      <Folder className="size-4 text-yellow-500 shrink-0" />
                    ) : (
                      <File className="size-4 text-muted-foreground shrink-0" />
                    )}
                    <span className={cn("truncate", entry.is_dir && "font-medium")}>
                      {entry.name}
                    </span>
                    {entry.is_dir && <ChevronRight className="size-3.5 text-muted-foreground ml-auto shrink-0" />}
                  </td>
                  <td className="px-4 py-1.5 text-right text-muted-foreground text-xs">
                    {entry.is_dir ? "—" : formatBytes(entry.size)}
                  </td>
                  <td className="px-4 py-1.5 text-muted-foreground text-xs">{formatDate(entry.modified)}</td>
                  <td className="px-4 py-1.5 text-muted-foreground font-mono text-xs">
                    {(entry.permissions & 0o777).toString(8).padStart(3, "0")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Status bar */}
      <div className="flex items-center px-3 py-1 border-t border-border shrink-0 bg-muted/20">
        <span className="text-xs text-muted-foreground">
          {entries.length} items{selected ? ` · ${selected.name} selected` : ""}
        </span>
      </div>
    </div>
  )
}
