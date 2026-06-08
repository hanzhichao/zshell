"use client"
import { useEffect } from "react"
import { useStore } from "@/lib/store"
import { listGroups, listHosts } from "@/lib/db"
import { Sidebar } from "./Sidebar"
import { TabBar } from "./TabBar"
import { HostList } from "@/components/hosts/HostList"
import { TerminalPane } from "@/components/terminal/TerminalPane"
import { FileManager } from "@/components/sftp/FileManager"
import { PanelLeftClose, PanelLeftOpen } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Toaster } from "sonner"

export function AppShell() {
  const {
    sessions,
    activeSessionId,
    updateSession,
    removeSession,
    toggleSidebar,
    sidebarOpen,
    setGroups,
    setHosts,
  } = useStore()

  // Load initial data
  useEffect(() => {
    listGroups().then(setGroups).catch(console.error)
    listHosts().then(setHosts).catch(console.error)
  }, [])

  const activeSession = sessions.find((s) => s.sessionId === activeSessionId)

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-background">
      <Sidebar />

      <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
        {/* Title bar area */}
        <div className="flex items-center h-14 border-b border-border shrink-0 px-3 gap-2 bg-background/80 backdrop-blur-sm"
          style={{ WebkitAppRegion: "drag" } as React.CSSProperties}
        >
          <Button
            variant="ghost"
            size="icon"
            className="size-8 shrink-0"
            onClick={toggleSidebar}
            style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
          >
            {sidebarOpen ? (
              <PanelLeftClose className="size-4" />
            ) : (
              <PanelLeftOpen className="size-4" />
            )}
          </Button>

          {/* Tab bar for open sessions */}
          <div className="flex-1 flex items-stretch h-full overflow-hidden"
            style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
          >
            <TabBar />
          </div>

          {/* Window traffic lights area (macOS) */}
          <div className="w-16 shrink-0" />
        </div>

        {/* Main content */}
        <div className="flex-1 overflow-hidden">
          {activeSession ? (
            <div className="w-full h-full">
              {activeSession.view === "terminal" ? (
                <TerminalPane
                  sessionId={activeSession.sessionId}
                  onClose={() =>
                    updateSession(activeSession.sessionId, { status: "disconnected" })
                  }
                />
              ) : (
                <FileManager host={activeSession.host} />
              )}
            </div>
          ) : (
            <HostList />
          )}
        </div>
      </div>

      <Toaster position="bottom-right" richColors />
    </div>
  )
}
