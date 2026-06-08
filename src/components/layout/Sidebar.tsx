"use client"
import { useState } from "react"
import { useStore } from "@/lib/store"
import { cn } from "@/lib/utils"
import type { Group } from "@/lib/types"
import { createGroup, deleteGroup, updateGroup } from "@/lib/db"
import {
  Server,
  FolderOpen,
  Plus,
  Trash2,
  Settings,
  ChevronRight,
  Terminal,
  Layers,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { GroupDialog } from "@/components/hosts/GroupDialog"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { ThemeToggle } from "@/components/layout/ThemeToggle"

export function Sidebar() {
  const { groups, hosts, selectedGroupId, sidebarOpen, setSelectedGroup, setGroups } = useStore()
  const [groupDialogOpen, setGroupDialogOpen] = useState(false)
  const [editGroup, setEditGroup] = useState<Group | null>(null)

  async function handleCreateGroup(name: string, color: string) {
    const g = await createGroup(name, color)
    setGroups([...groups, g])
    setGroupDialogOpen(false)
  }

  async function handleEditGroup(name: string, color: string) {
    if (!editGroup) return
    await updateGroup(editGroup.id, name, color)
    setGroups(groups.map((g) => (g.id === editGroup.id ? { ...g, name, color } : g)))
    setEditGroup(null)
  }

  async function handleDeleteGroup(id: string) {
    await deleteGroup(id)
    setGroups(groups.filter((g) => g.id !== id))
    if (selectedGroupId === id) setSelectedGroup(null)
  }

  const allCount = hosts.length

  return (
    <>
      <aside
        className={cn(
          "flex flex-col bg-sidebar-bg border-r border-sidebar-border h-full transition-all duration-200 select-none",
          sidebarOpen ? "w-56" : "w-14",
        )}
      >
        {/* Logo */}
        <div className="flex items-center gap-2 px-4 py-4 border-b border-sidebar-border h-14">
          <Terminal className="size-5 text-primary shrink-0" />
          {sidebarOpen && (
            <span className="font-semibold text-base tracking-tight">ZShell</span>
          )}
        </div>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto p-2 space-y-0.5">
          <SidebarItem
            icon={<Layers className="size-4" />}
            label="All Hosts"
            count={allCount}
            active={selectedGroupId === null}
            expanded={sidebarOpen}
            onClick={() => setSelectedGroup(null)}
          />

          {groups.length > 0 && sidebarOpen && (
            <p className="px-3 pt-3 pb-1 text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Groups
            </p>
          )}

          {groups.map((group) => {
            const count = hosts.filter((h) => h.group_id === group.id).length
            return (
              <SidebarItem
                key={group.id}
                icon={
                  <span
                    className="size-3 rounded-full shrink-0"
                    style={{ background: group.color }}
                  />
                }
                label={group.name}
                count={count}
                active={selectedGroupId === group.id}
                expanded={sidebarOpen}
                onClick={() => setSelectedGroup(group.id)}
                onEdit={sidebarOpen ? () => setEditGroup(group) : undefined}
                onDelete={sidebarOpen ? () => handleDeleteGroup(group.id) : undefined}
              />
            )
          })}

          {sidebarOpen && (
            <button
              onClick={() => setGroupDialogOpen(true)}
              className="flex items-center gap-2 w-full px-3 py-1.5 rounded-md text-sm text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
            >
              <Plus className="size-3.5" />
              New Group
            </button>
          )}
        </nav>

        {/* Bottom */}
        <div className="border-t border-sidebar-border p-2 flex flex-col gap-1">
          <ThemeToggle expanded={sidebarOpen} />
        </div>
      </aside>

      <GroupDialog
        open={groupDialogOpen || !!editGroup}
        group={editGroup}
        onOpenChange={(o) => {
          if (!o) {
            setGroupDialogOpen(false)
            setEditGroup(null)
          }
        }}
        onSave={editGroup ? handleEditGroup : handleCreateGroup}
      />
    </>
  )
}

function SidebarItem({
  icon,
  label,
  count,
  active,
  expanded,
  onClick,
  onEdit,
  onDelete,
}: {
  icon: React.ReactNode
  label: string
  count?: number
  active?: boolean
  expanded: boolean
  onClick: () => void
  onEdit?: () => void
  onDelete?: () => void
}) {
  const [hovered, setHovered] = useState(false)

  const content = (
    <button
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={cn(
        "flex items-center gap-2 w-full px-3 py-1.5 rounded-md text-sm transition-colors group",
        active
          ? "bg-primary text-primary-foreground"
          : "text-foreground/70 hover:text-foreground hover:bg-accent",
      )}
    >
      <span className="shrink-0">{icon}</span>
      {expanded && (
        <>
          <span className="flex-1 text-left truncate">{label}</span>
          {hovered && (onEdit || onDelete) ? (
            <span className="flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
              {onEdit && (
                <span
                  onClick={onEdit}
                  className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10"
                >
                  <ChevronRight className="size-3" />
                </span>
              )}
              {onDelete && (
                <span
                  onClick={onDelete}
                  className="p-0.5 rounded hover:bg-destructive/20 text-destructive"
                >
                  <Trash2 className="size-3" />
                </span>
              )}
            </span>
          ) : (
            typeof count === "number" && (
              <span
                className={cn(
                  "text-xs px-1.5 py-0.5 rounded-full",
                  active ? "bg-primary-foreground/20 text-primary-foreground" : "bg-muted text-muted-foreground",
                )}
              >
                {count}
              </span>
            )
          )}
        </>
      )}
    </button>
  )

  if (!expanded) {
    return (
      <TooltipProvider delayDuration={400}>
        <Tooltip>
          <TooltipTrigger asChild>{content}</TooltipTrigger>
          <TooltipContent side="right">{label}</TooltipContent>
        </Tooltip>
      </TooltipProvider>
    )
  }

  return content
}
