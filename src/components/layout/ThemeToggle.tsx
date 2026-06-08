"use client"
import { useTheme } from "next-themes"
import { Sun, Moon, Monitor } from "lucide-react"
import { cn } from "@/lib/utils"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"

const themes = [
  { value: "light", icon: Sun, label: "Light" },
  { value: "dark", icon: Moon, label: "Dark" },
  { value: "system", icon: Monitor, label: "System" },
] as const

export function ThemeToggle({ expanded }: { expanded: boolean }) {
  const { theme, setTheme } = useTheme()

  if (expanded) {
    return (
      <div className="flex items-center gap-1 px-2">
        <span className="text-xs text-muted-foreground mr-1">Theme</span>
        {themes.map(({ value, icon: Icon, label }) => (
          <TooltipProvider key={value} delayDuration={400}>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  onClick={() => setTheme(value)}
                  className={cn(
                    "p-1.5 rounded-md transition-colors",
                    theme === value
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground hover:bg-accent",
                  )}
                >
                  <Icon className="size-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="top">{label}</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        ))}
      </div>
    )
  }

  const current = themes.find((t) => t.value === theme) ?? themes[0]
  const Icon = current.icon
  return (
    <TooltipProvider delayDuration={400}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            onClick={() => {
              const idx = themes.findIndex((t) => t.value === theme)
              setTheme(themes[(idx + 1) % themes.length].value)
            }}
            className="flex items-center justify-center p-2 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent w-full"
          >
            <Icon className="size-4" />
          </button>
        </TooltipTrigger>
        <TooltipContent side="right">Toggle theme</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
