"use client"
import { useStore } from "@/lib/store"
import { cn } from "@/lib/utils"
import { X, Terminal, FolderOpen, Wifi, WifiOff, Loader2 } from "lucide-react"
import { invoke } from "@tauri-apps/api/core"

export function TabBar() {
  const { sessions, activeSessionId, setActiveSession, removeSession, updateSession } = useStore()

  if (sessions.length === 0) return null

  async function closeTab(sessionId: string) {
    try {
      await invoke("ssh_disconnect", { sessionId })
    } catch {}
    removeSession(sessionId)
  }

  return (
    <div className="flex items-stretch border-b border-border bg-muted/30 overflow-x-auto shrink-0 h-10">
      {sessions.map((sess) => {
        const active = sess.sessionId === activeSessionId
        return (
          <div
            key={sess.sessionId}
            onClick={() => setActiveSession(sess.sessionId)}
            className={cn(
              "flex items-center gap-1.5 px-3 border-r border-border cursor-pointer shrink-0 group transition-colors text-sm max-w-[200px]",
              active
                ? "bg-background text-foreground border-b-2 border-b-primary"
                : "text-muted-foreground hover:bg-background/50 hover:text-foreground",
            )}
          >
            <StatusIcon status={sess.status} view={sess.view} />
            <span className="truncate max-w-[120px]">{sess.host.label}</span>
            <button
              onClick={(e) => {
                e.stopPropagation()
                closeTab(sess.sessionId)
              }}
              className="ml-auto opacity-0 group-hover:opacity-100 hover:text-destructive p-0.5 rounded transition-all"
            >
              <X className="size-3" />
            </button>
          </div>
        )
      })}
    </div>
  )
}

function StatusIcon({ status, view }: { status: string; view: string }) {
  if (status === "connecting") return <Loader2 className="size-3.5 animate-spin text-yellow-500" />
  if (status === "disconnected" || status === "error") return <WifiOff className="size-3.5 text-destructive" />
  if (view === "sftp") return <FolderOpen className="size-3.5 text-blue-500" />
  return <Terminal className="size-3.5 text-green-500" />
}
