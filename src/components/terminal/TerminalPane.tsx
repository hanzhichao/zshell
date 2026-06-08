"use client"
import { useEffect, useRef } from "react"
import { invoke } from "@tauri-apps/api/core"
import { listen } from "@tauri-apps/api/event"

interface Props {
  sessionId: string
  onClose?: () => void
}

export function TerminalPane({ sessionId, onClose }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!containerRef.current) return

    let term: import("@xterm/xterm").Terminal
    let fitAddon: import("@xterm/addon-fit").FitAddon
    let unlistenOutput: (() => void) | null = null
    let unlistenClosed: (() => void) | null = null
    let resizeObserver: ResizeObserver | null = null
    let disposed = false

    ;(async () => {
      const [{ Terminal }, { FitAddon }, { WebLinksAddon }] = await Promise.all([
        import("@xterm/xterm"),
        import("@xterm/addon-fit"),
        import("@xterm/addon-web-links"),
      ])
      if (disposed || !containerRef.current) return

      term = new Terminal({
        cursorBlink: true,
        fontFamily: '"JetBrains Mono", "Cascadia Code", "Fira Code", "Consolas", monospace',
        fontSize: 13,
        lineHeight: 1.3,
        scrollback: 10000,
        allowTransparency: true,
        theme: {
          background: "#1e1e2e",
          foreground: "#cdd6f4",
          cursor: "#f5e0dc",
          cursorAccent: "#1e1e2e",
          selectionBackground: "#585b7066",
          black: "#45475a",
          red: "#f38ba8",
          green: "#a6e3a1",
          yellow: "#f9e2af",
          blue: "#89b4fa",
          magenta: "#f5c2e7",
          cyan: "#94e2d5",
          white: "#bac2de",
          brightBlack: "#585b7a",
          brightRed: "#f38ba8",
          brightGreen: "#a6e3a1",
          brightYellow: "#f9e2af",
          brightBlue: "#89b4fa",
          brightMagenta: "#f5c2e7",
          brightCyan: "#94e2d5",
          brightWhite: "#a6adc8",
        },
      })

      fitAddon = new FitAddon()
      const linksAddon = new WebLinksAddon()
      term.loadAddon(fitAddon)
      term.loadAddon(linksAddon)
      term.open(containerRef.current)
      fitAddon.fit()
      term.focus()

      // Send input to SSH session
      term.onData((data: string) => {
        // Encode as UTF-8 bytes → base64
        const bytes = new TextEncoder().encode(data)
        const binary = Array.from(bytes, (b) => String.fromCharCode(b)).join("")
        const encoded = btoa(binary)
        invoke("ssh_send_input", { sessionId, data: encoded }).catch(() => {})
      })

      // Listen for output
      const outputUnlisten = await listen<string>(`ssh:output:${sessionId}`, (event) => {
        if (!disposed) {
          const bytes = Uint8Array.from(atob(event.payload), (c) => c.charCodeAt(0))
          term.write(bytes)
        }
      })
      unlistenOutput = outputUnlisten

      // Listen for session close
      const closedUnlisten = await listen<string>(`ssh:closed:${sessionId}`, () => {
        if (!disposed) {
          term.write("\r\n\x1b[31m[Connection closed]\x1b[0m\r\n")
          onClose?.()
        }
      })
      unlistenClosed = closedUnlisten

      // Resize handling
      resizeObserver = new ResizeObserver(() => {
        if (!disposed) {
          try {
            fitAddon.fit()
            invoke("ssh_resize", {
              sessionId,
              cols: term.cols,
              rows: term.rows,
            }).catch(() => {})
          } catch {}
        }
      })
      resizeObserver.observe(containerRef.current)
    })()

    return () => {
      disposed = true
      unlistenOutput?.()
      unlistenClosed?.()
      resizeObserver?.disconnect()
      try { term?.dispose() } catch {}
    }
  }, [sessionId])

  return (
    <div
      ref={containerRef}
      className="w-full h-full"
      style={{ background: "#1e1e2e", padding: "6px" }}
    />
  )
}
